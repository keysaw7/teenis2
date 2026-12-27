import type * as Phaser from "phaser";
import { KICK, PLAYER } from "@teenis2/shared";
import type { PlayerState, Side } from "@teenis2/shared";
import { COLORS } from "../theme.ts";
import type { CourtCamera } from "./camera.ts";
import { FIGURE, POSES, loadSkin, skinTexture } from "./skins.ts";
import type { Facing, Pose } from "./skins.ts";

export type Reaction = "win" | "lose" | null;

function poseOf(gesture: PlayerState["gesture"], isAirborne: boolean): Pose {
  if (gesture === "head" || gesture === "lift" || gesture === "bicycle") return gesture;
  return isAirborne ? "smash" : "kick";
}

/** Fin des images 1, 2 et 3 après le contact, puis fin du geste. La retournée dure plus longtemps. */
const TIMING = [0.065, 0.145, 0.26] as const;
const BICYCLE_TIMING = [0.09, 0.22, KICK.cooldown] as const;
/** Inclinaison du corps dans la course latérale, à pleine vitesse. */
const LEAN = 0.13;

export class PlayerView {
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private stride = 0;
  private time = 0;
  private lean = 0;
  /** Les planches frappent du pied droit de l'image : retournées pour un ballon à gauche. */
  private isFlipped = false;
  private wasKicking = false;
  private reaction: Reaction = null;
  private reactionStart = 0;
  private contactPending = false;
  private contactTime: number | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly side: Side,
    private readonly skin: string,
    private readonly facing: Facing,
  ) {
    // La tenue d'un adversaire se charge pendant le décompte, sans retarder le match.
    loadSkin(scene, skin, side, facing);
    scene.load.start();
    this.shadow = scene.add.ellipse(0, 0, 96, 40, COLORS.ink, 0.32).setDepth(4);
    this.sprite = scene.add.image(0, 0, skinTexture(scene, skin, side, facing), 0)
      .setOrigin(FIGURE.originX, FIGURE.originY);
  }

  hide(): void {
    this.sprite.setVisible(false);
    this.shadow.setVisible(false);
  }

  showKickContact(): void {
    this.contactPending = true;
  }

  /** Dans le match : pieds interpolés en (x, y, z), ballon à la largeur `ballZ`. */
  update(
    camera: CourtCamera, player: PlayerState, x: number, y: number, z: number, ballZ: number,
    deltaSeconds: number, reaction: Reaction,
  ): void {
    const isOnLeft = camera.lateral(ballZ - z) < 0;
    const ground = camera.project(x, 0, z);
    const feet = camera.project(x, y, z);
    this.lean += (camera.lateral(player.vz) / PLAYER.runSpeed * LEAN - this.lean) * Math.min(1, deltaSeconds * 12);
    this.animate(player, y > 1, isOnLeft, deltaSeconds, reaction);
    const bounce = this.bounce(player, reaction);
    this.draw(feet.x, feet.y - bounce, feet.scale, camera.depthOf(x));
    this.shadow.setPosition(ground.x, ground.y)
      .setScale(ground.scale * (1 - Math.min(0.45, (y + bounce) / 320)));
  }

  /** Dans un menu : pieds en (x, y) à l'écran. */
  pose(x: number, y: number, scale: number, deltaSeconds: number, reaction: Reaction = null): void {
    this.animate(null, false, false, deltaSeconds, reaction);
    this.draw(x, y - this.bounce(null, reaction), scale, 400);
    this.shadow.setPosition(x, y).setScale(scale).setDepth(399);
  }

  private bounce(player: PlayerState | null, reaction: Reaction): number {
    const isStill = !player || Math.hypot(player.vx, player.vz) <= 60;
    return reaction === "win" && isStill ? Math.abs(Math.sin(this.time * 9)) * 16 : 0;
  }

  private draw(x: number, y: number, scale: number, depth: number): void {
    const size = scale * PLAYER.height / FIGURE.height;
    this.sprite.setPosition(x, y).setScale(this.isFlipped ? -size : size, size)
      .setRotation(this.lean).setDepth(depth);
  }

  private animate(
    player: PlayerState | null, isAirborne: boolean, isOnLeft: boolean, delta: number, reaction: Reaction,
  ): void {
    this.time += delta;
    const speed = player ? Math.hypot(player.vx, player.vz) : 0;
    const isRunning = !isAirborne && speed > 60;
    const sinceKick = player ? KICK.cooldown - player.kickCooldown : 0;
    const [contactEnd, followEnd, gestureEnd] = player?.gesture === "bicycle" ? BICYCLE_TIMING : TIMING;
    // Un saut lancé juste après la levée reprend la main sur elle.
    const isCut = player?.gesture === "lift" && isAirborne;
    const isKicking = !!player && player.kickCooldown > 0 && sinceKick < gestureEnd && !isCut;
    if (isKicking && (!this.wasKicking || this.contactPending)) this.isFlipped = isOnLeft;
    this.wasKicking = isKicking;

    if (this.contactPending) this.contactTime = this.time;
    else if (!isKicking) this.contactTime = null;
    this.contactPending = false;
    if (this.reaction !== reaction) {
      this.reaction = reaction;
      this.reactionStart = this.time;
    }

    let pose: Pose = "idle";
    let frame = Math.floor(this.time * 5);
    if (player && isKicking) {
      pose = poseOf(player.gesture, isAirborne);
      // Sur contact, on saute immédiatement l'armé, y compris pour un tir anticipé.
      const elapsed = this.contactTime === null ? sinceKick - 0.035 : this.time - this.contactTime;
      frame = elapsed < 0 ? 0 : elapsed < contactEnd ? 1 : elapsed < followEnd ? 2 : 3;
    } else if (player && isAirborne) {
      pose = player.vy > 0 ? "jump" : "fall";
    } else if (isRunning) {
      this.stride += delta * (6 + speed * 0.019);
      pose = "run";
      frame = Math.floor(this.stride * 4 / Math.PI);
    } else if (reaction) {
      const elapsed = this.time - this.reactionStart;
      pose = reaction === "win" ? "win" : "sad";
      frame = reaction === "win" ? Math.floor(elapsed * 6) : Number(elapsed >= 0.42);
    }
    const { start, count } = POSES[pose];
    this.sprite.setTexture(
      skinTexture(this.scene, this.skin, this.side, this.facing), start + frame % count,
    );
  }
}
