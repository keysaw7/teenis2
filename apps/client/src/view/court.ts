import * as Phaser from "phaser";
import { COURT, DEFAULT_MAP } from "@teenis2/shared";
import { COLORS } from "../theme.ts";
import { CourtCamera, fitCamera } from "./camera.ts";
import { groundOf, mapTexture } from "./maps.ts";
import { WORLD_VIEW, onScreen } from "./screen.ts";
import type { ScreenEdges } from "./screen.ts";

/** Lignes de service, comme au tennis : à un peu plus de la moitié du demi-court. */
const SERVICE_X = 377;
/** Largeur des lignes, en unités du monde. Celles en travers sont écrasées par la perspective. */
const LINE = { along: 9, across: 13 } as const;
const STRIPES = 12;
const SHADES = 16;
/** Bas du panorama, un peu au-dessus de la ligne de fond adverse, et fondu avec le sol. */
const HORIZON = { gap: 30, fade: 80 } as const;
/** Dans leurs images : pied du filet au milieu du court, et pied d'un objet. */
const NET = { x: 380, y: 210, halfWidth: 361 } as const;
const PROP = { x: 98, y: 130, scale: 0.86 } as const;
/** Objets de chaque côté du court, hors de portée des joueurs. */
const PROP_SPOTS = [560, 250, -90].flatMap((x) => [{ x, z: -452 }, { x, z: 452 }]);

const mix = (from: number, to: number, t: number) => {
  const a = Phaser.Display.Color.ValueToColor(from);
  const b = Phaser.Display.Color.ValueToColor(to);
  const { r, g, b: blue } = Phaser.Display.Color.Interpolate.ColorWithColor(a, b, 100, t * 100);
  return Phaser.Display.Color.GetColor(r, g, blue);
};

/** Décor d'un match ou d'un menu : panorama, sol, court et objets. Il se redessine quand l'écran change. */
export class Court {
  // Le décor est symétrique : il est identique vu des deux camps.
  private readonly camera = new CourtCamera(0);
  private readonly view: Phaser.GameObjects.Image;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly props: Phaser.GameObjects.Image[];
  private net: Phaser.GameObjects.Image | null = null;
  private edges!: ScreenEdges;

  constructor(private readonly scene: Phaser.Scene, private map: string) {
    this.view = scene.add.image(0, 0, mapTexture(scene, map, "fond")).setOrigin(0.5, 1).setDepth(0);
    this.ground = scene.add.graphics().setDepth(1);
    this.props = PROP_SPOTS.map(() => scene.add.image(0, 0, mapTexture(scene, map, "objet")).setDepth(1.5));
    onScreen(scene, (safe, edges) => {
      scene.cameras.main.setScroll(edges.left, edges.top);
      fitCamera(safe);
      this.edges = edges;
      this.draw();
    });
  }

  addNet(): void {
    this.net = this.scene.add.image(0, 0, mapTexture(this.scene, this.map, "filet"))
      .setDepth(this.camera.depthOf(0));
    this.draw();
  }

  setMap(map: string): void {
    this.map = map;
    this.view.setTexture(mapTexture(this.scene, map, "fond"));
    for (const prop of this.props) prop.setTexture(mapTexture(this.scene, map, "objet"));
    this.net?.setTexture(mapTexture(this.scene, map, "filet"));
    this.draw();
  }

  private draw(): void {
    const { camera, edges } = this;
    const horizon = camera.project(COURT.halfLength, 0, 0).y - HORIZON.gap;
    this.view.setPosition(WORLD_VIEW.width / 2, horizon);
    // Tablette : le panorama couvre toute la largeur.
    this.view.setScale(Math.max(1, (edges.right - edges.left) / this.view.width));

    this.ground.clear();
    this.drawGround(horizon);
    this.drawCourt();
    this.drawLines();

    this.props.forEach((prop, index) => {
      const { x, z } = PROP_SPOTS[index]!;
      const p = camera.project(x, 0, z);
      prop.setOrigin(PROP.x / prop.width, PROP.y / prop.height).setPosition(p.x, p.y)
        .setScale(p.scale * PROP.scale);
      // L'image est dessinée pour le côté droit.
      if (z < 0) prop.setOrigin(1 - PROP.x / prop.width, PROP.y / prop.height).setFlipX(true);
    });
    if (this.net) {
      const foot = camera.project(0, 0, 0);
      this.net.setOrigin(NET.x / this.net.width, NET.y / this.net.height).setPosition(foot.x, foot.y)
        .setScale(foot.scale * (COURT.halfWidth + 24) / NET.halfWidth);
    }
  }

  private drawGround(horizon: number): void {
    const { ground, edges: { left, right, bottom } } = this;
    const { soil: [far, middle, near] } = groundOf(this.map);
    const width = right - left + 40;
    const band = (top: number, end: number, from: number, to: number, alpha = 1) => {
      ground.fillGradientStyle(from, from, to, to, alpha, alpha, 1, 1);
      ground.fillRect(left - 20, top, width, end - top);
    };
    const center = this.camera.project(COURT.halfLength * 0.4, 0, 0).y;
    band(horizon - HORIZON.fade, horizon, far, far, 0);
    band(horizon, center, far, middle);
    band(center, bottom + 20, middle, near);
  }

  private drawCourt(): void {
    const { ground } = this;
    const { court: [far, near], hasStripes } = groundOf(this.map);
    const { halfLength: length, halfWidth: width } = COURT;
    ground.fillStyle(COLORS.ink, 0.24);
    this.quad(-length - 24, length + 10, -width - 22, width + 22);
    ground.fillStyle(mix(far, COLORS.ink, 0.12));
    this.quad(-length - 10, length + 6, -width - 10, width + 10);
    // Chaque teinte recouvre tout ce qui est devant : pas de joint visible entre deux bandes.
    for (let i = 0; i < SHADES; i++) {
      ground.fillStyle(mix(far, near, i / (SHADES - 1)));
      this.quad(-length, length - (2 * length * i) / SHADES, -width, width);
    }
    if (!hasStripes) return;
    ground.fillStyle(COLORS.ink, 0.1);
    const step = (2 * width) / STRIPES;
    for (let i = 0; i < STRIPES; i += 2) this.quad(-length, length, -width + i * step, -width + (i + 1) * step);
  }

  private drawLines(): void {
    const { halfLength: length, halfWidth: width } = COURT;
    const { along, across } = LINE;
    this.ground.fillStyle(groundOf(this.map).line);
    for (const x of [length, SERVICE_X, -SERVICE_X, -length]) {
      const inner = x > 0 ? x - across : x;
      this.quad(inner, inner + across, -width, width);
    }
    for (const z of [-width, width - along]) this.quad(-length, length, z, z + along);
    this.quad(-SERVICE_X, SERVICE_X, -along / 2, along / 2);
  }

  /** Rectangle posé au sol, en coordonnées du monde. */
  private quad(x0: number, x1: number, z0: number, z1: number): void {
    const at = (x: number, z: number) => {
      const { x: px, y } = this.camera.project(x, 0, z);
      return new Phaser.Math.Vector2(px, y);
    };
    this.ground.fillPoints([at(x1, z0), at(x1, z1), at(x0, z1), at(x0, z0)], true);
  }
}

/** Cadre la scène sur la zone de jeu et affiche le décor avec le court. */
export const addCourt = (scene: Phaser.Scene, map: string = DEFAULT_MAP): Court => new Court(scene, map);

/** Voile sombre : le décor passe en retrait derrière un menu. */
export function dimCourt(scene: Phaser.Scene, color: number, alpha: number, depth = 2): void {
  scene.add.rectangle(WORLD_VIEW.width / 2, WORLD_VIEW.height / 2, 3000, 4000, color, alpha).setDepth(depth);
}
