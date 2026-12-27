import * as Phaser from "phaser";
import { AIM, KICK } from "@teenis2/shared";
import type { Aim, PlayerInput } from "@teenis2/shared";
import type { CourtCamera } from "../view/camera.ts";
import { queueImage } from "../view/loader.ts";
import { WORLD_VIEW, onScreen } from "../view/screen.ts";
import { CONTROLS, loadSpots, radiusOf } from "./layout.ts";
import type { Spot } from "./layout.ts";

const STICK_RADIUS = 110;
const DEAD_ZONE = 0.12;
/** Inclinaison qui suffit pour courir à pleine vitesse : le pouce bouge peu. */
const FULL_TILT = 0.55;
/** Le doigt doit glisser d'autant sur FRAPPE pour viser ; en dessous, c'est un simple appui. */
const AIM_START = 26;
/** Glissement qui amène la mire d'une position neutre jusqu'à une ligne. */
const AIM_RANGE = 150;
/** Durée minimale d'un appui, en ms : un tap plus court qu'une image compte quand même. */
const MIN_PRESS = 50;
const CENTER = WORLD_VIEW.width / 2;
/** Au-dessus, le haut de l'écran est réservé au score et aux boutons du menu. */
const TOUCH_TOP = 330;

const GLYPHS = { jump: "saut", kick: "chaussure" } as const;
const BUTTONS = { jump: "jump", kick: "shoot" } as const;

/** Joystick à 100 %, au repos. */
export function addStickView(scene: Phaser.Scene): { view: Phaser.GameObjects.Container; knob: Phaser.GameObjects.Image } {
  const base = scene.add.image(0, 0, "stick").setDisplaySize(264, 264);
  const knob = scene.add.image(0, 0, "knob").setDisplaySize(116, 116);
  return { view: scene.add.container(0, 0, [base, knob]).setDepth(450), knob };
}

/** Bouton à 100 %, avec son symbole. */
export function addTouchView(
  scene: Phaser.Scene, id: "jump" | "kick",
): { view: Phaser.GameObjects.Container; icon: Phaser.GameObjects.Image } {
  const { radius } = CONTROLS[id];
  const bg = scene.add.image(0, 0, BUTTONS[id]).setDisplaySize(radius * 2.12, radius * 2.12);
  const icon = scene.add.image(0, -3, GLYPHS[id]).setScale(radius / 80);
  return { view: scene.add.container(0, 0, [bg, icon]).setDepth(450), icon };
}

/**
 * Commandes pour un téléphone droit, tenu à deux mains. Pouce gauche : se déplacer.
 * Pouce droit : sauter, ou frapper. Toucher FRAPPE quand le ballon est là tire aussitôt dans la direction du stick ;
 * le toucher avant et glisser place une mire dans le camp adverse, et relâcher tire.
 */
export class Controls {
  private stickPointer: number | null = null;
  /** Direction à l'écran : droite et bas. */
  private stick = { x: 0, y: 0 };
  /** Place et taille choisies dans les réglages. */
  private home: Spot = { x: 0, y: 0, scale: 1 };
  private readonly origin = { x: 0, y: 0 };
  private readonly base: Phaser.GameObjects.Container;
  private readonly knob: Phaser.GameObjects.Image;
  private readonly jump: TouchButton;
  private readonly kick: TouchButton;
  private aimStart = { x: 0, y: 0 };
  private kickPressedAt = 0;
  /** L'appui en cours a déjà frappé : le relâcher ne fait plus rien. */
  private isSpent = false;
  /** Visée en cours, à l'écran : droite, et longueur de 0 à 1. */
  private aiming: { right: number; depth: number } | null = null;
  /** Frappe décidée, tenue quelques images pour que le match la voie. */
  private shot: { until: number; aim: Aim | null } | null = null;
  private readonly keys: Record<string, Phaser.Input.Keyboard.Key> | undefined;

  static readonly IMAGES = ["stick", "knob", "saut", "chaussure", "jump", "shoot", "lever"];

  static queue(scene: Phaser.Scene): void {
    for (const key of Controls.IMAGES) queueImage(scene, key, `sprites/${key}.webp`);
  }

  constructor(private readonly scene: Phaser.Scene, private readonly camera: CourtCamera) {
    const { view, knob } = addStickView(scene);
    this.base = view;
    this.knob = knob;
    this.jump = new TouchButton(scene, "jump");
    this.kick = new TouchButton(scene, "kick");

    onScreen(scene, (area) => {
      const spots = loadSpots(area);
      this.home = spots.stick;
      this.base.setScale(this.home.scale);
      this.jump.place(spots.jump);
      this.kick.place(spots.kick);
      this.resetStick();
    });

    this.keys = scene.input.keyboard?.addKeys(
      "LEFT,RIGHT,UP,DOWN,A,Q,D,W,Z,S,SPACE,X,K,SHIFT",
    ) as Record<string, Phaser.Input.Keyboard.Key> | undefined;

    scene.input.on("pointerdown", this.onDown, this);
    scene.input.on("pointermove", this.onMove, this);
    scene.input.on("pointerup", this.onUp, this);
    scene.input.on("pointerupoutside", this.onUp, this);
    scene.game.events.on(Phaser.Core.Events.BLUR, this.release, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.game.events.off(Phaser.Core.Events.BLUR, this.release, this);
    });
  }

  hide(): void {
    this.release();
    this.base.setVisible(false);
    this.jump.hide();
    this.kick.hide();
  }

  /** Le bouton de saut montre quand il va lever le ballon. */
  showLift(isLift: boolean): void {
    this.jump.setGlyph(isLift ? "lever" : "saut");
  }

  /** Point visé tant que le doigt n'a pas relâché, ou null. */
  get aim(): Aim | null {
    if (!this.aiming) return null;
    return { depth: this.aiming.depth, side: this.camera.toWorld(this.aiming.right, 0).z };
  }

  /** `isBallHere` : une frappe toucherait le ballon maintenant. */
  read(isBallHere: boolean): PlayerInput {
    if (isBallHere) this.strike();
    const down = (...names: string[]) => names.some((name) => this.keys?.[name]?.isDown);
    const keyX = Number(down("RIGHT", "D")) - Number(down("LEFT", "A", "Q"));
    const keyY = Number(down("DOWN", "S")) - Number(down("UP", "W", "Z"));
    const hasKeys = keyX !== 0 || keyY !== 0;
    const move = this.camera.toWorld(hasKeys ? keyX : this.stick.x, hasKeys ? keyY : this.stick.y);
    const { shot } = this;
    if (shot && performance.now() >= shot.until) this.shot = null;
    return {
      moveX: move.x,
      moveZ: move.z,
      jump: this.jump.read() || down("SPACE"),
      kick: shot !== null || down("X", "K", "SHIFT"),
      aim: shot?.aim ?? null,
    };
  }

  /** Frappe dès l'appui, ou dès que le ballon arrive juste après, sauf si le joueur est en train de viser. */
  private strike(): void {
    const now = performance.now();
    if (!this.kick.isHeld || this.isSpent || this.aiming) return;
    if (now - this.kickPressedAt > KICK.activeTime * 1000) return;
    this.isSpent = true;
    this.shot = { until: now + MIN_PRESS, aim: null };
  }

  /** Position du doigt dans la zone de jeu. */
  private locate(pointer: Phaser.Input.Pointer): { x: number; y: number } {
    const { scrollX, scrollY } = this.scene.cameras.main;
    return { x: pointer.x + scrollX, y: pointer.y + scrollY };
  }

  private onDown(pointer: Phaser.Input.Pointer): void {
    const point = this.locate(pointer);
    if (point.y < TOUCH_TOP) return;
    // Zones tactiles plus larges que les boutons ; le plus proche gagne.
    const nearest = [this.jump, this.kick]
      .map((button) => ({ button, distance: button.distance(point) }))
      .sort((a, b) => a.distance - b.distance)[0]!;
    // Le joystick occupe la moitié d'écran où il est posé.
    const isStickHalf = (point.x < CENTER) === (this.home.x < CENTER);
    if (!isStickHalf || nearest.distance < 0) {
      if (nearest.distance >= 90) return;
      if (nearest.button === this.kick && this.kick.isHeld) return;
      nearest.button.press(pointer.id);
      if (nearest.button === this.kick) {
        this.aimStart = point;
        this.kickPressedAt = performance.now();
        this.isSpent = false;
      }
      return;
    }
    // Le joystick se place sous le pouce.
    if (this.stickPointer !== null) return;
    this.stickPointer = pointer.id;
    this.origin.x = point.x;
    this.origin.y = point.y;
    this.onMove(pointer);
  }

  private onMove(pointer: Phaser.Input.Pointer): void {
    const { x, y } = this.locate(pointer);
    if (this.kick.isHeldBy(pointer.id)) {
      this.moveAim(x - this.aimStart.x, y - this.aimStart.y);
      return;
    }
    if (pointer.id !== this.stickPointer) return;
    const reach = STICK_RADIUS * this.home.scale;
    const size = Math.hypot(x - this.origin.x, y - this.origin.y);
    if (size > reach) {
      // Le joystick suit le pouce qui déborde : un demi-tour répond tout de suite.
      const excess = 1 - reach / size;
      this.origin.x += (x - this.origin.x) * excess;
      this.origin.y += (y - this.origin.y) * excess;
    }
    const dx = (x - this.origin.x) / reach;
    const dy = (y - this.origin.y) / reach;
    const tilt = Math.hypot(dx, dy);
    const speed = tilt < DEAD_ZONE ? 0 : Math.min(1, tilt / FULL_TILT) / tilt;
    this.stick = { x: dx * speed, y: dy * speed };
    this.base.setPosition(this.origin.x, this.origin.y);
    this.knob.setPosition(dx * STICK_RADIUS, dy * STICK_RADIUS);
  }

  private moveAim(dx: number, dy: number): void {
    if (this.isSpent) return;
    // Une fois la mire sortie, on peut la ramener au centre sans la perdre.
    if (!this.aiming && Math.hypot(dx, dy) < AIM_START) return;
    const middle = (AIM.middle - AIM.short) / (AIM.long - AIM.short);
    const up = Phaser.Math.Clamp(-dy / AIM_RANGE, -1, 1);
    this.aiming = {
      right: Phaser.Math.Clamp(dx / AIM_RANGE, -1, 1),
      depth: middle + up * (up > 0 ? 1 - middle : middle),
    };
    this.kick.shiftGlyph(this.aiming.right * 40, -up * 40);
  }

  private onUp(pointer: Phaser.Input.Pointer): void {
    this.jump.release(pointer.id);
    if (this.kick.isHeldBy(pointer.id)) {
      if (!this.isSpent) this.shot = { until: performance.now() + MIN_PRESS, aim: this.aim };
      this.endAim();
    }
    if (pointer.id === this.stickPointer) this.resetStick();
  }

  private endAim(): void {
    this.aiming = null;
    this.kick.reset();
    this.kick.shiftGlyph(0, 0);
  }

  /** Relâche tout, sans frapper, quand l'appli passe en arrière-plan. */
  private release(): void {
    this.shot = null;
    this.jump.reset();
    this.endAim();
    this.resetStick();
  }

  private resetStick(): void {
    this.stickPointer = null;
    this.stick = { x: 0, y: 0 };
    this.base.setPosition(this.home.x, this.home.y);
    this.knob.setPosition(0, 0);
  }
}

class TouchButton {
  private pointerId: number | null = null;
  /** Appui pas encore pris en compte par le match. */
  private isPending = false;
  private pressedAt = 0;
  private readonly button: Phaser.GameObjects.Container;
  private readonly icon: Phaser.GameObjects.Image;

  private spot: Spot = { x: 0, y: 0, scale: 1 };

  constructor(scene: Phaser.Scene, private readonly id: "jump" | "kick") {
    const { view, icon } = addTouchView(scene, id);
    this.button = view;
    this.icon = icon;
  }

  get isHeld(): boolean {
    return this.pointerId !== null;
  }

  isHeldBy(id: number): boolean {
    return this.pointerId === id;
  }

  hide(): void {
    this.button.setVisible(false);
  }

  setGlyph(glyph: string): void {
    this.icon.setTexture(glyph);
  }

  shiftGlyph(x: number, y: number): void {
    this.icon.setPosition(x, y - 3);
  }

  /** État du bouton pour cette image. */
  read(): boolean {
    const isPressed = this.pointerId !== null || this.isPending;
    if (performance.now() - this.pressedAt >= MIN_PRESS) this.isPending = false;
    return isPressed;
  }

  place(spot: Spot): void {
    this.spot = spot;
    this.button.setPosition(spot.x, spot.y).setScale(spot.scale);
  }

  /** Distance au bord du bouton, négative à l'intérieur. */
  distance(point: { x: number; y: number }): number {
    return Math.hypot(point.x - this.button.x, point.y - this.button.y) - radiusOf(this.id, this.spot);
  }

  press(id: number): void {
    this.pointerId = id;
    this.isPending = true;
    this.pressedAt = performance.now();
    this.button.setScale(this.spot.scale * 0.9);
  }

  reset(): void {
    this.isPending = false;
    this.release(this.pointerId);
  }

  release(id: number | null): void {
    if (id !== this.pointerId) return;
    this.pointerId = null;
    this.button.setScale(this.spot.scale);
  }
}
