import * as Phaser from "phaser";
import { AIM } from "@teenis2/shared";
import type { Aim, PlayerInput } from "@teenis2/shared";
import type { CourtCamera } from "../view/camera.ts";
import { queueImage } from "../view/loader.ts";
import { WORLD_VIEW, onScreen } from "../view/screen.ts";

const STICK_RADIUS = 110;
const DEAD_ZONE = 0.2;
/** Le doigt doit glisser d'autant sur FRAPPE pour viser ; en dessous, c'est un simple appui. */
const AIM_START = 26;
/** Glissement qui amène la mire d'une position neutre jusqu'à une ligne. */
const AIM_RANGE = 150;
/** Durée minimale d'un appui, en ms : un tap plus court qu'une image compte quand même. */
const MIN_PRESS = 50;
const CENTER = WORLD_VIEW.width / 2;
/** Au-dessus, le haut de l'écran est réservé au score et aux boutons du menu. */
const TOUCH_TOP = 330;

/**
 * Commandes pour un téléphone droit, tenu à deux mains. Pouce gauche : se déplacer.
 * Pouce droit : sauter, ou frapper. Toucher FRAPPE tire dans la direction du stick ;
 * glisser dessus place une mire dans le camp adverse, et relâcher tire.
 */
export class Controls {
  private stickPointer: number | null = null;
  /** Direction à l'écran : droite et bas. */
  private stick = { x: 0, y: 0 };
  private readonly home = { x: 0, y: 0 };
  private readonly origin = { x: 0, y: 0 };
  private readonly base: Phaser.GameObjects.Image;
  private readonly knob: Phaser.GameObjects.Image;
  private readonly jump: TouchButton;
  private readonly kick: TouchButton;
  private aimStart = { x: 0, y: 0 };
  /** Visée en cours, à l'écran : droite, et longueur de 0 à 1. */
  private aiming: { right: number; depth: number } | null = null;
  /** Frappe décidée au relâchement, tenue quelques images pour que le match la voie. */
  private shot: { until: number; aim: Aim | null } | null = null;
  private readonly keys: Record<string, Phaser.Input.Keyboard.Key> | undefined;

  static readonly IMAGES = ["stick", "knob", "saut", "chaussure", "jump", "shoot", "lever"];

  static queue(scene: Phaser.Scene): void {
    for (const key of Controls.IMAGES) queueImage(scene, key, `sprites/${key}.webp`);
  }

  constructor(private readonly scene: Phaser.Scene, private readonly camera: CourtCamera) {
    this.base = scene.add.image(0, 0, "stick").setDisplaySize(264, 264).setDepth(450);
    this.knob = scene.add.image(0, 0, "knob").setDisplaySize(116, 116).setDepth(451);
    this.jump = new TouchButton(scene, 92, "jump", "saut");
    this.kick = new TouchButton(scene, 122, "shoot", "chaussure");

    onScreen(scene, ({ left, right, bottom }) => {
      this.home.x = left + 205;
      this.home.y = bottom - 185;
      this.kick.moveTo(right - 185, bottom - 195);
      this.jump.moveTo(right - 430, bottom - 145);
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
    this.knob.setVisible(false);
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

  read(): PlayerInput {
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
    if (point.x >= CENTER || nearest.distance < 0) {
      if (nearest.distance >= 90) return;
      if (nearest.button === this.kick && this.kick.isHeld) return;
      nearest.button.press(pointer.id);
      if (nearest.button === this.kick) this.aimStart = point;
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
    const dx = x - this.origin.x;
    const dy = y - this.origin.y;
    const size = Math.hypot(dx, dy);
    const ratio = size > STICK_RADIUS ? STICK_RADIUS / size : 1;
    const isActive = size > STICK_RADIUS * DEAD_ZONE;
    this.stick = isActive
      ? { x: (dx * ratio) / STICK_RADIUS, y: (dy * ratio) / STICK_RADIUS }
      : { x: 0, y: 0 };
    this.base.setPosition(this.origin.x, this.origin.y);
    this.knob.setPosition(this.origin.x + dx * ratio, this.origin.y + dy * ratio);
  }

  private moveAim(dx: number, dy: number): void {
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
      this.shot = { until: performance.now() + MIN_PRESS, aim: this.aim };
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
    this.knob.setPosition(this.home.x, this.home.y);
  }
}

class TouchButton {
  private pointerId: number | null = null;
  /** Appui pas encore pris en compte par le match. */
  private isPending = false;
  private pressedAt = 0;
  private readonly button: Phaser.GameObjects.Container;
  private readonly icon: Phaser.GameObjects.Image;

  constructor(
    scene: Phaser.Scene,
    private readonly radius: number,
    texture: string,
    glyph: string,
  ) {
    const diameter = radius * 2.12;
    const bg = scene.add.image(0, 0, texture).setDisplaySize(diameter, diameter);
    this.icon = scene.add.image(0, -3, glyph).setScale(radius / 80);
    this.button = scene.add.container(0, 0, [bg, this.icon]).setDepth(450);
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

  moveTo(x: number, y: number): void {
    this.button.setPosition(x, y);
  }

  /** Distance au bord du bouton, négative à l'intérieur. */
  distance(point: { x: number; y: number }): number {
    return Math.hypot(point.x - this.button.x, point.y - this.button.y) - this.radius;
  }

  press(id: number): void {
    this.pointerId = id;
    this.isPending = true;
    this.pressedAt = performance.now();
    this.button.setScale(0.9);
  }

  reset(): void {
    this.isPending = false;
    this.release(this.pointerId);
  }

  release(id: number | null): void {
    if (id !== this.pointerId) return;
    this.pointerId = null;
    this.button.setScale(1);
  }
}
