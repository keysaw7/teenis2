import * as Phaser from "phaser";
import { KICK, PLAYER } from "@teenis2/shared";
import type { PlayerState, Side } from "@teenis2/shared";
import { COLORS } from "../theme.ts";
import type { CourtCamera } from "./camera.ts";
import { FIGURE, POSES, queueSkin, skinTexture } from "./skins.ts";
import type { Facing, Pose } from "./skins.ts";
import { startLoading } from "./loader.ts";

export type Reaction = "win" | "lose" | null;
type Hit = "kick" | "smash" | "head" | "lift" | "bicycle";
interface Point { x: number; y: number }

function hitOf(gesture: PlayerState["gesture"], isAirborne: boolean): Hit {
  if (gesture === "head" || gesture === "lift" || gesture === "bicycle") return gesture;
  return isAirborne ? "smash" : "kick";
}

/** Images de contact de chaque coup, avec la place du ballon dans la case. La plus proche est choisie. */
type Contact = readonly [frame: number, x: number, y: number];
const CONTACTS: Record<Facing, Record<Hit, readonly Contact[]>> = {
  dos: {
    kick: [[18, 300, 216], [17, 296, 156], [21, 258, 138]],
    smash: [[22, 264, 200], [21, 258, 138]],
    head: [[25, 171, 60]],
    lift: [[29, 246, 216]],
    bicycle: [[33, 224, 48]],
  },
  face: {
    kick: [[18, 280, 212], [17, 286, 180], [21, 258, 136]],
    smash: [[22, 260, 236], [21, 258, 136]],
    head: [[25, 152, 60]],
    lift: [[29, 206, 216]],
    bicycle: [[33, 190, 48]],
  },
};

/** Fin des images 1, 2 et 3 après le contact, puis fin du geste. La retournée dure plus longtemps. */
const TIMING = [0.065, 0.145, 0.26] as const;
const BICYCLE_TIMING = [0.1, 0.2, KICK.cooldown] as const;
/** Inclinaison du corps dans la course latérale, à pleine vitesse. */
const LEAN = 0.13;
/** Course : foulées par seconde (en radians) à l'arrêt et par unité de vitesse, et hauteur du rebond à chaque pas. */
const RUN = { base: 6, bySpeed: 0.0155, hop: 11 } as const;
/** Le corps se décale vers le ballon au contact, au plus d'autant (unités du monde), puis revient. */
const STEP = { side: 80, up: 75, down: 45 } as const;
/** Au sol, un ballon bas fait plier le joueur : il ne peut pas descendre. */
const MIN_SQUASH = 0.84;
/** Retournée : angle pendant l'élan, puis au contact, tête en bas ; le corps finit ensuite son tour. */
const FLIP = { windUp: 0.35, contact: 0.75, end: Math.PI * 2 } as const;
/** Centre du corps, autour duquel il tourne. */
const PIVOT = { x: 160, y: 165 } as const;
/** `behind` : assez loin derrière pour ne jamais passer devant le joueur qui avance. */
const GHOST = { every: 0.045, alpha: 0.3, duration: 200, behind: 12 } as const;

const UNIT = PLAYER.height / FIGURE.height;

export class PlayerView {
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private stride = 0;
  private isRunning = false;
  private time = 0;
  private lean = 0;
  /** Les planches frappent du pied droit de l'image : retournées pour un ballon à gauche. */
  private isFlipped = false;
  private wasKicking = false;
  private reaction: Reaction = null;
  private reactionStart = 0;
  /** Ballon touché, dans le monde, jusqu'à ce que l'image suivante en tienne compte. */
  private pending: { x: number; y: number; z: number } | null = null;
  private contactTime: number | null = null;
  private contactFrame: number | null = null;
  /** Décalage du corps au contact, en unités du monde à l'écran (droite, bas). */
  private step: Point = { x: 0, y: 0 };
  private squash = 1;
  private spin = 0;
  private frame = 0;
  private ghostDelay = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly side: Side,
    private readonly skin: string,
    private readonly facing: Facing,
  ) {
    // La tenue d'un adversaire peut arriver pendant le décompte, sans retarder le match.
    queueSkin(scene, skin, side, facing);
    startLoading(scene);
    this.shadow = scene.add.ellipse(0, 0, 96, 40, COLORS.ink, 0.32).setDepth(4);
    this.sprite = scene.add.image(0, 0, "__DEFAULT").setVisible(false);
  }

  hide(): void {
    this.sprite.destroy();
    this.shadow.destroy();
  }

  /** Le ballon vient d'être touché en (x, y, z). */
  showContact(x: number, y: number, z: number): void {
    this.pending = { x, y, z };
  }

  /** Pieds interpolés en (x, y, z), ballon à la largeur `ballZ`. */
  update(
    camera: CourtCamera, player: PlayerState, x: number, y: number, z: number, ballZ: number,
    delta: number, reaction: Reaction,
  ): void {
    this.time += delta;
    const isAirborne = y > 1;
    const ground = camera.project(x, 0, z);
    const feet = camera.project(x, y, z);
    this.lean += (camera.lateral(player.vz) / PLAYER.runSpeed * LEAN - this.lean) * Math.min(1, delta * 12);
    const ball = this.pending && camera.project(this.pending.x, this.pending.y, this.pending.z);
    this.animate(player, isAirborne, camera.lateral(ballZ - z) < 0, delta, reaction, ball && {
      x: (ball.x - feet.x) / feet.scale, y: (ball.y - feet.y) / feet.scale,
    });
    const isStill = Math.hypot(player.vx, player.vz) <= 60;
    const bounce = reaction === "win" && isStill ? Math.abs(Math.sin(this.time * 9)) * 16 : this.hop();
    this.draw(feet.x, feet.y - bounce, feet.scale, camera.depthOf(x), delta);
    const height = y + bounce + Math.max(0, -this.step.y);
    this.shadow.setPosition(ground.x + this.step.x * ground.scale, ground.y)
      .setScale(ground.scale * (1 - Math.min(0.45, height / 320)));
  }

  /** Petit envol pendant la poussée, pieds au sol pendant l'appui. */
  private hop(): number {
    return this.isRunning ? Math.max(0, Math.sin(this.stride * 2)) * RUN.hop : 0;
  }

  private draw(x: number, y: number, scale: number, depth: number, delta: number): void {
    const texture = skinTexture(this.scene, this.skin, this.side, this.facing);
    this.sprite.setVisible(texture !== null);
    if (!texture) return;
    this.sprite.setTexture(texture, String(this.frame)).setOrigin(FIGURE.footX / FIGURE.cell, FIGURE.footY / FIGURE.cell);
    const size = scale * UNIT * FIGURE.cell / this.sprite.width;
    // La retournée tourne autour du corps, la course penche autour des pieds.
    const feet = this.spin ? this.around(FIGURE.footX, FIGURE.footY) : { x: 0, y: 0 };
    this.sprite
      .setPosition(x + (feet.x + this.step.x) * scale, y + (feet.y + this.step.y) * scale)
      .setScale(this.isFlipped ? -size : size, size * this.squash)
      .setRotation(this.spin || this.lean).setDepth(depth);
    if (this.spin) this.leaveGhost(delta);
    else this.ghostDelay = 0;
  }

  /** Position d'un point de la case par rapport aux pieds, corps tourné, en unités du monde. */
  private around(x: number, y: number): Point {
    const mirror = this.isFlipped ? -1 : 1;
    const dx = (x - PIVOT.x) * mirror * UNIT;
    const dy = (y - PIVOT.y) * UNIT;
    const cos = Math.cos(this.spin);
    const sin = Math.sin(this.spin);
    return {
      x: (PIVOT.x - FIGURE.footX) * mirror * UNIT + dx * cos - dy * sin,
      y: (PIVOT.y - FIGURE.footY) * UNIT + dx * sin + dy * cos,
    };
  }

  /** Traînée de la couleur du camp derrière une retournée. */
  private leaveGhost(delta: number): void {
    this.ghostDelay -= delta;
    if (this.ghostDelay > 0) return;
    this.ghostDelay = GHOST.every;
    const { sprite, scene } = this;
    const ghost = scene.add.image(sprite.x, sprite.y, sprite.texture.key, sprite.frame.name)
      .setOrigin(sprite.originX, sprite.originY).setScale(sprite.scaleX, sprite.scaleY)
      .setRotation(sprite.rotation).setDepth(sprite.depth - GHOST.behind)
      .setTint(COLORS.teams[this.side]).setTintMode(Phaser.TintModes.FILL).setAlpha(GHOST.alpha);
    scene.tweens.add({ targets: ghost, alpha: 0, duration: GHOST.duration, onComplete: () => ghost.destroy() });
  }

  /** Choisit l'image de contact et décale le corps pour que le pied, ou la tête, touche le ballon. */
  private reach(hit: Hit, ball: Point, isAirborne: boolean): void {
    this.isFlipped = ball.x < 0;
    this.spin = hit === "bicycle" ? this.turn(FLIP.contact) : 0;
    const gaps = CONTACTS[this.facing][hit].map(([frame, x, y]) => {
      const at = this.around(x, y);
      return { frame, height: -at.y, x: ball.x - at.x, y: ball.y - at.y };
    });
    const { frame, height, x, y } = gaps.reduce((best, gap) => Math.abs(gap.y) < Math.abs(best.y) ? gap : best);
    const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
    this.contactFrame = frame;
    this.step = {
      x: clamp(x, -STEP.side, STEP.side),
      y: clamp(y, -STEP.up, isAirborne ? STEP.down : 0),
    };
    this.squash = isAirborne ? 1 : clamp(1 - Math.max(0, y) / height, MIN_SQUASH, 1);
  }

  private turn(angle: number): number {
    return this.isFlipped ? angle : -angle;
  }

  private animate(
    player: PlayerState, isAirborne: boolean, isOnLeft: boolean, delta: number, reaction: Reaction, ball: Point | null,
  ): void {
    const speed = Math.hypot(player.vx, player.vz);
    const isBicycle = player.gesture === "bicycle";
    const sinceKick = KICK.cooldown - player.kickCooldown;
    const [contactEnd, followEnd, gestureEnd] = isBicycle ? BICYCLE_TIMING : TIMING;
    // Un saut lancé juste après la levée reprend la main sur elle ; on ne finit pas une retournée debout au sol.
    const isCut = (player.gesture === "lift" && isAirborne) || (isBicycle && !isAirborne);
    const isKicking = player.kickCooldown > 0 && sinceKick < gestureEnd && !isCut;
    if (isKicking && !this.wasKicking) this.isFlipped = isOnLeft;
    this.wasKicking = isKicking;
    this.spin = 0;
    this.isRunning = !isKicking && !isAirborne && speed > 60;

    if (ball) {
      this.contactTime = this.time;
      this.reach(hitOf(player.gesture, isAirborne), ball, isAirborne);
      this.pending = null;
    } else if (!isKicking) {
      this.contactTime = null;
      this.contactFrame = null;
    }
    if (this.reaction !== reaction) {
      this.reaction = reaction;
      this.reactionStart = this.time;
    }

    if (isKicking) {
      const { start } = POSES[hitOf(player.gesture, isAirborne)];
      // Sur contact, on saute immédiatement l'armé, y compris pour un tir anticipé.
      const elapsed = this.contactTime === null ? sinceKick - 0.035 : this.time - this.contactTime;
      const phase = elapsed < 0 ? 0 : elapsed < contactEnd ? 1 : elapsed < followEnd ? 2 : 3;
      this.frame = phase === 1 ? this.contactFrame ?? start + 1 : start + phase;
      if (isBicycle) this.spin = this.turn(this.flipAngle(elapsed, contactEnd, gestureEnd));
      if (elapsed > contactEnd) this.settle(delta);
      return;
    }
    this.settle(delta);
    let pose: Pose = "idle";
    let index = Math.floor(this.time * 5);
    if (isAirborne) {
      pose = player.vy > 0 ? "jump" : "fall";
    } else if (this.isRunning) {
      this.stride += delta * (RUN.base + speed * RUN.bySpeed);
      pose = "run";
      index = Math.floor(this.stride * 2 / Math.PI);
    } else if (reaction) {
      const elapsed = this.time - this.reactionStart;
      pose = reaction === "win" ? "win" : "sad";
      index = reaction === "win" ? Math.floor(elapsed * 6) : Number(elapsed >= 0.42);
    }
    const { start, count } = POSES[pose];
    this.frame = start + index % count;
  }

  private flipAngle(elapsed: number, contactEnd: number, end: number): number {
    if (elapsed < 0) return FLIP.windUp;
    // Le contact reste lisible un instant, puis le corps bascule jusqu'à retomber sur ses pieds.
    if (elapsed < contactEnd) return FLIP.contact + (elapsed / contactEnd) * 0.2;
    const t = Math.min(1, (elapsed - contactEnd) / (end - contactEnd));
    const from = FLIP.contact + 0.2;
    return from + (FLIP.end - from) * (1 - (1 - t) ** 1.6);
  }

  /** Le corps revient à sa vraie place après le contact. */
  private settle(delta: number): void {
    const rest = Math.exp(-delta * 16);
    this.step = { x: this.step.x * rest, y: this.step.y * rest };
    this.squash = 1 - (1 - this.squash) * rest;
  }
}
