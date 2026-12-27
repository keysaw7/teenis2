import { BALL, COURT, KICK, LIFT } from "./config.ts";
import {
  attackDir, ballGravity, canLift, isInCourt, otherSide, shotFor, timeToHeight,
} from "./simulation.ts";
import type { GameState, PlayerInput, Side } from "./types.ts";

export const BOT_LEVELS = ["easy", "medium", "hard"] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];

interface BotSkill {
  /** Part de la vitesse de course utilisée. */
  speed: number;
  /** Temps avant de réagir à une frappe adverse. */
  reaction: number;
  /** Erreur de placement maximale, en unités du monde. */
  error: number;
  smashChance: number;
  headChance: number;
  /** Chance de lever le ballon pour tenter une retournée. */
  liftChance: number;
  /** Chance de relever encore, comme un jongle. */
  juggleChance: number;
  /** Chance de viser le côté laissé libre par l'adversaire. */
  openSideChance: number;
  /** Écart maximal du tir vers les côtés, de 0 (au centre) à 1 (près des lignes). */
  width: number;
}

/** Réglages de difficulté du bot. */
const SKILLS: Record<BotLevel, BotSkill> = {
  easy: {
    speed: 0.51, reaction: 0.4, error: 120, smashChance: 0.08, headChance: 0.1,
    liftChance: 0, juggleChance: 0, openSideChance: 0.35, width: 0.45,
  },
  medium: {
    speed: 0.59, reaction: 0.3, error: 105, smashChance: 0.35, headChance: 0.3,
    liftChance: 0.15, juggleChance: 0.25, openSideChance: 0.7, width: 0.8,
  },
  hard: {
    speed: 0.77, reaction: 0.15, error: 60, smashChance: 0.55, headChance: 0.35,
    liftChance: 0.25, juggleChance: 0.2, openSideChance: 0.88, width: 0.95,
  },
};

/** Nombre entre 0 et 1, stable pendant toute une frappe : le bot n'hésite pas. */
function noise(state: GameState, side: Side, salt: number): number {
  const n = state.rally + 31 * (state.score[0] + state.score[1]) + 7 * side + 101 * salt;
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
}

/** Où frapper le ballon : après son rebond si possible, sinon de volée. */
function meetingPoint(state: GameState): { x: number; z: number; landsIn: boolean } {
  const { ball } = state;
  const gravity = ballGravity(state.rally);
  const at = (t: number) => ({ x: ball.x + ball.vx * t, z: ball.z + ball.vz * t });
  const landing = timeToHeight(ball, BALL.radius, gravity) ?? 0;
  if (state.hasBounced) {
    return { ...at(timeToHeight(ball, 80, gravity) ?? landing), landsIn: true };
  }
  const spot = at(landing);
  const rise = Math.abs(ball.vy - gravity * landing) * BALL.bounce;
  const after = (rise / gravity) * 1.35 * BALL.grip;
  const x = spot.x + ball.vx * after;
  const z = spot.z + ball.vz * after;
  const landsIn = isInCourt(spot.x, spot.z);
  if (Math.abs(x) > COURT.halfLength + COURT.marginX - 20) {
    return { ...at(timeToHeight(ball, 110, gravity) ?? landing), landsIn };
  }
  return { x, z, landsIn };
}

/** Où intercepter le ballon à cette hauteur avant son rebond, s'il redescend assez près du filet. */
function airPoint(state: GameState, height: number): { x: number; z: number; landsIn: boolean } | null {
  const { ball } = state;
  const t = timeToHeight(ball, height, ballGravity(state.rally));
  if (state.hasBounced || t === null) return null;
  const x = ball.x + ball.vx * t;
  const isClose = x * attackDir(state.hitter) > 60 && Math.abs(x) < COURT.halfLength * 0.8;
  return isClose ? { x, z: ball.z + ball.vz * t, landsIn: true } : null;
}

export function botInput(state: GameState, side: Side, level: BotLevel = "medium"): PlayerInput {
  const skill = SKILLS[level];
  const me = state.players[side];
  const opponent = state.players[otherSide(side)];
  const { ball } = state;
  const dir = attackDir(side);

  const goTo = (x: number, z: number, kick = false, jump = false): PlayerInput => {
    const dx = x - me.x;
    const dz = z - me.z;
    const gap = Math.sqrt(dx * dx + dz * dz);
    const speed = gap < 12 ? 0 : Math.min(1, gap / 60) * skill.speed;
    return { moveX: gap && (dx / gap) * speed, moveZ: gap && (dz / gap) * speed, jump, kick, aim: null };
  };

  // Vise loin de l'adversaire en largeur, avec des surprises.
  const away = opponent.z > 0 ? -1 : 1;
  const aim: PlayerInput = {
    moveX: dir * (noise(state, side, 1) < 0.25 ? -0.7 : 0.6),
    moveZ: (noise(state, side, 4) < skill.openSideChance ? away : -away) *
      (0.2 + (skill.width - 0.2) * noise(state, side, 5)),
    jump: false,
    kick: true,
    aim: null,
  };

  if (state.phase === "serve" && state.server === side) {
    return state.phaseTime > 1.1 && !me.kickHeld ? aim : goTo(me.x, 0);
  }
  // Sur certaines frappes, il monte au filet pour tenter un smash.
  const isAttacking = noise(state, side, 6) < skill.smashChance;
  const homeX = -dir * COURT.halfLength * (isAttacking ? 0.5 : 0.8);
  if (state.phase !== "rally" || state.hitter === side) return goTo(homeX, 0);
  if (state.sinceKick < skill.reaction) return goTo(me.x, me.z);

  if (state.lifts > 0) {
    const gravity = ballGravity(state.rally);
    const time = timeToHeight(ball, LIFT.catchHeight, gravity) ?? 0;
    const moving = goTo(ball.x + ball.vx * time - dir * 15, ball.z + ball.vz * time);
    const shot = me.kickHeld ? null : shotFor(state, side);
    if (me.y > 0) return shot === "bicycle" && ball.vy < 0 ? aim : moving;
    if (ball.vy > 0) return moving;
    if (state.lifts < LIFT.max && noise(state, side, 8 + state.lifts) < skill.juggleChance) {
      const spot = timeToHeight(ball, 90, gravity) ?? 0;
      const under = goTo(ball.x + ball.vx * spot - dir * 15, ball.z + ball.vz * spot);
      return { ...under, jump: ball.y < 110 && canLift(state, side) && !me.jumpHeld };
    }
    // Trop tard pour sauter : il renvoie de la tête ou du pied.
    if (ball.y < LIFT.catchHeight - 30) return shot ? aim : moving;
    return { ...moving, jump: time < 0.2 && !me.jumpHeld };
  }

  // S'il est déjà assez près, il prend le ballon en l'air au lieu d'attendre le rebond.
  const nearby = (height: number) => {
    const point = airPoint(state, height);
    return point && Math.abs(point.x - me.x) < 170 && Math.abs(point.z - me.z) < 170 ? point : null;
  };
  // Parfois de la tête, sinon en smash.
  const headSpot = noise(state, side, 7) < skill.headChance ? nearby(190) : null;
  const smashSpot = headSpot ? null : nearby(220);
  const target = headSpot ?? smashSpot ?? meetingPoint(state);
  // Le ballon va sortir : on le laisse filer.
  if (!target.landsIn) return goTo(homeX, 0);

  const errorX = (noise(state, side, 2) - 0.5) * 2 * skill.error;
  const errorZ = (noise(state, side, 3) - 0.5) * 2 * skill.error;
  const moving = goTo(target.x - dir * 30 + errorX, target.z + errorZ);
  const isAbove = ball.y < 290 && ball.y > LIFT.maxHeight && Math.abs(ball.x - me.x) < 120 && Math.abs(ball.z - me.z) < 90;
  if (smashSpot && isAbove && me.y === 0) return { ...moving, jump: !me.jumpHeld };
  const shot = me.kickHeld ? null : shotFor(state, side);
  if (!shot) return moving;
  if (headSpot && ball.vy < 0 && shot === "head") return aim;

  // En montant, il attend le smash ; ensuite il prend aussi le ballon de la tête.
  if (me.y > 0) return ball.y >= KICK.smashHeight && (shot !== "head" || me.vy < 0) ? aim : moving;
  // Au sol, attend que le ballon redescende ou soit sur le point de s'éloigner.
  const isLeaving = (me.x - ball.x) * dir > 40;
  const isComingDown = ball.vy < 0 && ball.y < 130;
  if (!isComingDown && !isLeaving) return moving;
  const wantsLift = noise(state, side, 8) < skill.liftChance && canLift(state, side) && !me.jumpHeld;
  return wantsLift ? { ...goTo(me.x, me.z), jump: true } : aim;
}
