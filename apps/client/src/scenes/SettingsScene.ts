import * as Phaser from "phaser";
import { Controls, addStickView, addTouchView } from "../input/Controls.ts";
import {
  IDS, SCALE, defaultSpots, loadSpots, moveSpot, radiusOf, resizeSpot, saveSpots,
} from "../input/layout.ts";
import type { Area, ControlId, Spots } from "../input/layout.ts";
import { COLORS, textStyle } from "../theme.ts";
import { addButton, addMenuButton, addSoundButton } from "../view/button.ts";
import { addCourt, dimCourt } from "../view/court.ts";
import { whenLoaded } from "../view/loader.ts";
import { WORLD_VIEW, onScreen } from "../view/screen.ts";

const CENTER = WORLD_VIEW.width / 2;
const NAMES: Record<ControlId, string> = { stick: "Joystick", jump: "Saut", kick: "Frappe" };
/** Le doigt peut attraper une commande un peu à côté. */
const GRAB = 24;

/** Réglage des commandes tactiles : on les glisse à leur place et on change leur taille. */
export class SettingsScene extends Phaser.Scene {
  private views!: Record<ControlId, Phaser.GameObjects.Container>;
  private ring!: Phaser.GameObjects.Graphics;
  private label!: Phaser.GameObjects.Text;
  private spots!: Spots;
  private area!: Area;
  private selected: ControlId = "kick";
  private drag: { pointer: number; dx: number; dy: number } | null = null;

  constructor() {
    super("Settings");
  }

  create(): void {
    this.drag = null;
    addCourt(this);
    dimCourt(this, COLORS.ink, 0.42);
    const back = () => this.scene.start("Menu");
    addMenuButton(this, back);
    addSoundButton(this);
    this.input.keyboard?.once("keydown-ESC", back);
    this.add.text(CENTER, 250, "Réglages", textStyle(104)).setOrigin(0.5).setDepth(500);
    Controls.queue(this);
    whenLoaded(this, () => Controls.IMAGES.every((key) => this.textures.exists(key)), () => {
      this.addPanel();
      this.showControls();
    });
  }

  private showControls(): void {
    this.views = {
      stick: addStickView(this).view,
      jump: addTouchView(this, "jump").view,
      kick: addTouchView(this, "kick").view,
    };
    this.ring = this.add.graphics().setDepth(449);
    onScreen(this, (area) => {
      this.area = area;
      this.spots = loadSpots(area);
      this.refresh();
    });
    this.input.on("pointerdown", this.onDown, this);
    this.input.on("pointermove", this.onMove, this);
    this.input.on("pointerup", this.onUp, this);
    this.input.on("pointerupoutside", this.onUp, this);
  }

  private addPanel(): void {
    this.add.text(CENTER, 360, "Glisse un bouton pour le déplacer", textStyle(48)).setOrigin(0.5).setDepth(500);
    this.label = this.add.text(CENTER, 530, "", textStyle(66)).setOrigin(0.5).setDepth(500);
    const size = { width: 190, height: 150, font: 110 };
    addButton(this, CENTER - 400, 530, "–", COLORS.secondary, () => this.resize(-SCALE.step), size);
    addButton(this, CENTER + 400, 530, "+", COLORS.secondary, () => this.resize(SCALE.step), size);
    addButton(this, CENTER, 710, "RÉINITIALISER", COLORS.neutral, () => this.change(defaultSpots(this.area)), {
      width: 620, height: 130, font: 60,
    });
  }

  private resize(delta: number): void {
    this.change(resizeSpot(this.spots, this.selected, this.spots[this.selected].scale + delta, this.area));
  }

  private change(spots: Spots): void {
    this.spots = spots;
    saveSpots(spots, this.area);
    this.refresh();
  }

  private refresh(): void {
    for (const id of IDS) {
      const { x, y, scale } = this.spots[id];
      this.views[id].setPosition(x, y).setScale(scale);
    }
    const spot = this.spots[this.selected];
    this.ring.clear().lineStyle(8, COLORS.white).strokeCircle(spot.x, spot.y, radiusOf(this.selected, spot) + 10);
    this.label.setText(`${NAMES[this.selected]} ${Math.round(spot.scale * 100)} %`);
  }

  private locate(pointer: Phaser.Input.Pointer): { x: number; y: number } {
    const { scrollX, scrollY } = this.cameras.main;
    return { x: pointer.x + scrollX, y: pointer.y + scrollY };
  }

  private onDown(pointer: Phaser.Input.Pointer): void {
    if (this.drag) return;
    const { x, y } = this.locate(pointer);
    const distance = (id: ControlId) =>
      Math.hypot(x - this.spots[id].x, y - this.spots[id].y) - radiusOf(id, this.spots[id]);
    const nearest = [...IDS].sort((a, b) => distance(a) - distance(b))[0]!;
    if (distance(nearest) > GRAB) return;
    this.selected = nearest;
    this.drag = { pointer: pointer.id, dx: this.spots[nearest].x - x, dy: this.spots[nearest].y - y };
    this.refresh();
  }

  private onMove(pointer: Phaser.Input.Pointer): void {
    if (pointer.id !== this.drag?.pointer) return;
    const { x, y } = this.locate(pointer);
    this.spots = moveSpot(this.spots, this.selected, x + this.drag.dx, y + this.drag.dy, this.area);
    this.refresh();
  }

  private onUp(pointer: Phaser.Input.Pointer): void {
    if (pointer.id !== this.drag?.pointer) return;
    this.drag = null;
    saveSpots(this.spots, this.area);
  }
}
