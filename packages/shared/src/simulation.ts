import { AIM, BALL, BICYCLE, COURT, DT, HEAD, KICK, LIFT, PLAYER, RULES } from "./config.ts";
import type {
  Aim, BallState, GameEvent, GameState, PlayerInput, PlayerState, PointReason, Shot, Side,
} from "./types.ts";

export const NO_INPUT: PlayerInput = { moveX: 0, moveZ: 0, jump: false, kick: false, aim: null };

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const approach = (v: number, target: number, step: number) =>
  v < target ? Math.min(v + step, target) : Math.max(v - step, target);
const length = (a: number, b: number) => Math.sqrt(a * a + b * b);

/** Sens vers le filet : +1 pour orange, -1 pour bleu. */
export const attackDir = (side: Side): 1 | -1 => (side === 0 ? 1 : -1);
export const otherSide = (side: Side): Side => (side === 0 ? 1 : 0);

/** Limite la direction à un cercle : la diagonale n'est pas plus rapide. */
export function clampMove(x: number, z: number): { x: number; z: number } {
  const size = Math.max(1, length(x, z));
  return { x: x / size, z: z / size };
}

function createPlayer(side: Side): PlayerState {
  return {
    x: -attackDir(side) * PLAYER.spawnX, y: 0, z: 0,
    vx: 0, vy: 0, vz: 0,
    kickActive: 0, kickCooldown: 0, jumpHeld: false, kickHeld: false,
    gesture: "kick",
    aim: null,
  };
}

export function createGame(server: Side = 0): GameState {
  const state: GameState = {
    tick: 0,
    phase: "serve",
    phaseTime: 0,
    score: [0, 0],
    server,
    firstServer: server,
    winner: null,
    lastPoint: null,
    players: [createPlayer(0), createPlayer(1)],
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 },
    hitter: server,
    hasBounced: false,
    lifts: 0,
    rally: 0,
    sinceKick: 0,
  };
  startServe(state, server);
  return state;
}

function startServe(state: GameState, server: Side): void {
  state.phase = "serve";
  state.phaseTime = 0;
  state.server = server;
  state.players = [createPlayer(0), createPlayer(1)];
  state.players[server].x = -attackDir(server) * (COURT.halfLength + 30);
  state.hitter = server;
  state.hasBounced = false;
  state.lifts = 0;
  state.rally = 0;
  state.sinceKick = 0;
  holdBall(state);
}

/** Pendant le service, le ballon reste devant le serveur. */
function holdBall(state: GameState): void {
  const p = state.players[state.server];
  state.ball = { x: p.x + attackDir(state.server) * 40, y: 92, z: p.z + 6, vx: 0, vy: 0, vz: 0 };
}

/** Gravité du ballon : elle augmente avec l'échange, donc le jeu accélère. */
export const ballGravity = (rally: number): number =>
  BALL.gravity * Math.min(BALL.maxPace, 1 + BALL.rallyPace * rally);

/** Temps avant que le ballon redescende à la hauteur `y`, ou null s'il n'y passe pas. */
export function timeToHeight(ball: BallState, y: number, gravity: number): number | null {
  const d = ball.vy * ball.vy + 2 * gravity * (ball.y - y);
  if (d < 0) return null;
  const t = (ball.vy + Math.sqrt(d)) / gravity;
  return t >= 0 ? t : null;
}

export const isInCourt = (x: number, z: number): boolean =>
  Math.abs(x) <= COURT.halfLength + BALL.radius && Math.abs(z) <= COURT.halfWidth + BALL.radius;

/**
 * Avance le match d'un tick (DT) en modifiant `state`.
 * Déterministe : ni hasard, ni horloge, ni affichage. Le téléphone et le serveur
 * exécutent exactement ce code.
 */
export function step(state: GameState, inputs: readonly [PlayerInput, PlayerInput]): GameEvent[] {
  const events: GameEvent[] = [];
  state.tick++;
  if (state.phase === "finished") return events;
  state.phaseTime += DT;
  state.sinceKick += DT;

  for (const side of [0, 1] as const) {
    const isServing = state.phase === "serve" && state.server === side;
    const p = state.players[side];
    const input = inputs[side];
    const lifts = input.jump && !p.jumpHeld && canLift(state, side);
    const swings = input.kick && !p.kickHeld && p.kickCooldown === 0;
    movePlayer(p, input, side, isServing, lifts);
    if (lifts) {
      liftBall(state, side, input, events);
    } else if (swings) {
      p.kickActive = KICK.activeTime;
      p.kickCooldown = KICK.cooldown;
      p.gesture = shotFor(state, side) ?? missedShot(state, side);
      p.aim = input.aim;
    }
  }

  if (state.phase === "serve") {
    holdBall(state);
    const isReady = state.phaseTime >= RULES.serveDelay;
    const wantsServe = state.players[state.server].kickActive > 0;
    if ((isReady && wantsServe) || state.phaseTime >= RULES.serveLimit) {
      state.phase = "rally";
      kickBall(state, state.server, inputs[state.server], "kick", events);
    }
    return events;
  }

  moveBall(state, events);

  if (state.phase === "point") {
    if (state.phaseTime >= RULES.pointPause) nextPoint(state, events);
    return events;
  }

  const receiver = otherSide(state.hitter);
  const shot = state.players[receiver].kickActive > 0 ? shotFor(state, receiver) : null;
  if (shot) kickBall(state, receiver, inputs[receiver], shot, events);
  return events;
}

function movePlayer(
  p: PlayerState, input: PlayerInput, side: Side, isServing: boolean, isLifting: boolean,
): void {
  const isGrounded = p.y === 0;
  const move = clampMove(input.moveX, input.moveZ);
  const accel = (isGrounded ? PLAYER.groundAccel : PLAYER.airAccel) * DT;
  const speed = isGrounded ? PLAYER.runSpeed : PLAYER.airSpeed;
  p.vx = approach(p.vx, isServing ? 0 : move.x * speed, accel);
  p.vz = approach(p.vz, move.z * speed, accel);

  if (input.jump && !p.jumpHeld && isGrounded && !isServing && !isLifting) p.vy = PLAYER.jumpSpeed;
  p.jumpHeld = input.jump;

  p.kickActive = Math.max(0, p.kickActive - DT);
  p.kickCooldown = Math.max(0, p.kickCooldown - DT);
  p.kickHeld = input.kick;

  p.vy -= PLAYER.gravity * DT;
  p.x += p.vx * DT;
  p.y += p.vy * DT;
  p.z += p.vz * DT;
  if (p.y <= 0) {
    p.y = 0;
    p.vy = 0;
  }

  // Distance au filet, mesurée de la même façon des deux côtés.
  const dir = attackDir(side);
  const depth = clamp(-p.x * dir, PLAYER.netGap, COURT.halfLength + COURT.marginX);
  if (depth !== -p.x * dir) {
    p.x = -depth * dir;
    p.vx = 0;
  }
  const maxZ = isServing ? COURT.halfWidth * 0.8 : COURT.halfWidth + COURT.marginZ;
  if (Math.abs(p.z) > maxZ) {
    p.z = clamp(p.z, -maxZ, maxZ);
    p.vz = 0;
  }
}

/** Le ballon est-il à portée du pied, ou de la tête ? */
function isInReach(state: GameState, side: Side, isHeading: boolean): boolean {
  const { ball } = state;
  const p = state.players[side];
  const dir = attackDir(side);
  // Pas de frappe par-dessus le filet, dans le camp adverse.
  if (ball.x * dir > 0) return false;
  const height = ball.y - p.y;
  const { forward } = isHeading ? HEAD : KICK;
  const distance = length(ball.x - (p.x + dir * forward), ball.z - p.z);
  if (isHeading) {
    return distance <= HEAD.reach && height >= HEAD.minHeight && height <= HEAD.maxHeight;
  }
  return distance <= KICK.reach && height > -BALL.radius && height <= KICK.reachHeight;
}

/** Le geste qui toucherait le ballon maintenant, ou null s'il est hors de portée. */
export function shotFor(state: GameState, side: Side): Shot | null {
  const { y } = state.players[side];
  const isGrounded = y === 0;
  // En l'air : la tête prend les ballons trop hauts pour le pied, sauf après une levée (retournée).
  const canHead = isGrounded || (state.lifts === 0 && state.ball.y - y >= HEAD.airHeight);
  if (canHead && isInReach(state, side, true)) return "head";
  if (!isInReach(state, side, false)) return null;
  if (isGrounded || state.ball.y < KICK.smashHeight) return "kick";
  return state.lifts > 0 ? "bicycle" : "smash";
}

/** Geste montré quand la frappe part avant que le ballon soit à portée. */
function missedShot(state: GameState, side: Side): Shot {
  if (state.players[side].y === 0) return "kick";
  return state.lifts > 0 && state.hitter !== side ? "bicycle" : "smash";
}

/** Les pieds au sol, sur un ballon bas. Pour relever, il faut attendre que le ballon retombe. */
export function canLift(state: GameState, side: Side): boolean {
  const isReady = state.lifts === 0 || (state.lifts < LIFT.max && state.ball.vy < 0);
  return state.phase === "rally" && state.hitter !== side && isReady &&
    state.players[side].y === 0 && state.ball.y <= LIFT.maxHeight && isInReach(state, side, false);
}

/** Envoie le ballon en cloche au-dessus du joueur, décalé dans la direction du stick. */
function liftBall(state: GameState, side: Side, input: PlayerInput, events: GameEvent[]): void {
  const { ball } = state;
  const p = state.players[side];
  const dir = attackDir(side);
  const move = clampMove(input.moveX, input.moveZ);
  const depth = clamp(-(p.x + move.x * LIFT.drift) * dir, PLAYER.netGap + 30, COURT.halfLength + 40);
  const targetZ = clamp(p.z + move.z * LIFT.drift, -COURT.halfWidth, COURT.halfWidth);

  const gravity = ballGravity(state.rally);
  events.push({ type: "lift", side, x: ball.x, y: ball.y, z: ball.z });
  ball.vy = Math.sqrt(2 * gravity * (LIFT.apex - ball.y));
  const time = timeToHeight(ball, LIFT.catchHeight, gravity) ?? 1;
  ball.vx = (-depth * dir - ball.x) / time;
  ball.vz = (targetZ - ball.z) / time;
  state.lifts++;
  p.gesture = "lift";
  p.kickActive = 0;
  p.kickCooldown = KICK.cooldown;
}

/** Vers le filet : long. Sans direction : milieu. Vers l'arrière : court. */
function stickAim(side: Side, input: PlayerInput): Aim {
  const move = clampMove(input.moveX, input.moveZ);
  const forward = move.x * attackDir(side);
  const middle = (AIM.middle - AIM.short) / (AIM.long - AIM.short);
  return { depth: middle + forward * (forward > 0 ? 1 - middle : middle), side: move.z };
}

/** Point du court visé. Un ballon frappé loin du corps tombera un peu à côté. */
export function aimPoint(side: Side, aim: Aim): { x: number; z: number } {
  const depth = AIM.short + (AIM.long - AIM.short) * aim.depth;
  return {
    x: attackDir(side) * depth * COURT.halfLength,
    z: aim.side * AIM.side * COURT.halfWidth,
  };
}

function kickBall(
  state: GameState, side: Side, input: PlayerInput, shot: Shot, events: GameEvent[],
): void {
  const { ball } = state;
  const p = state.players[side];
  const isServe = state.rally === 0;

  p.kickActive = 0;
  p.gesture = shot;
  state.hitter = side;
  state.hasBounced = false;
  state.lifts = 0;
  state.sinceKick = 0;
  state.rally++;
  const gravity = ballGravity(state.rally);

  const target = aimPoint(side, p.aim ?? stickAim(side, input));
  const { stretch: drift } = shot === "head" ? HEAD : shot === "bicycle" ? BICYCLE : KICK;
  const stretch = isServe ? 0 : (ball.z - p.z) * drift;
  const targetX = target.x;
  const targetZ = target.z + stretch;
  // 0 au filet, 1 à partir du milieu.
  const reach = clamp((Math.abs(targetX) / COURT.halfLength - AIM.short) / (AIM.middle - AIM.short), 0, 1);
  const lift = AIM.shortLoft + (1 - AIM.shortLoft) * reach;

  const loft = shot !== "head" ? KICK.loft : p.y > 0 ? HEAD.airLoft : HEAD.loft;
  const speed = shot === "bicycle" ? BICYCLE.speed : shot === "smash" ? KICK.smashSpeed : null;
  const time = speed
    ? smashTime(ball, targetX, targetZ, gravity, speed)
    : Math.max(
      loftTime(ball, targetX, gravity, loft * lift),
      shot === "head" ? length(targetX - ball.x, targetZ - ball.z) / HEAD.maxSpeed : 0,
    );
  ball.vx = (targetX - ball.x) / time;
  ball.vz = (targetZ - ball.z) / time;
  ball.vy = riseFor(ball, time, gravity);
  events.push({ type: "kick", side, shot, x: ball.x, y: ball.y, z: ball.z });
}

/** Vitesse verticale pour toucher le sol dans exactement `time` secondes. */
const riseFor = (ball: BallState, time: number, gravity: number) =>
  (BALL.radius - ball.y) / time + (gravity * time) / 2;

/** Vrai si un tir vers `targetX` en `time` secondes passe au-dessus du filet. */
function clearsNet(ball: BallState, targetX: number, time: number, gravity: number): boolean {
  const t = (-ball.x / (targetX - ball.x)) * time;
  const y = ball.y + riseFor(ball, time, gravity) * t - (gravity * t * t) / 2;
  return y > COURT.netHeight + BALL.radius + 10;
}

function loftTime(ball: BallState, targetX: number, gravity: number, loft: number): number {
  const apex = Math.max(ball.y, COURT.netHeight) + loft;
  let time =
    Math.sqrt((2 * (apex - ball.y)) / gravity) + Math.sqrt((2 * (apex - BALL.radius)) / gravity);
  for (let i = 0; i < 20 && !clearsNet(ball, targetX, time, gravity); i++) time *= 1.05;
  return time;
}

function smashTime(
  ball: BallState, targetX: number, targetZ: number, gravity: number, speed: number,
): number {
  let time = length(targetX - ball.x, targetZ - ball.z) / speed;
  // Trop tendu, il finirait dans le filet : on ralentit jusqu'à ce qu'il passe.
  for (let i = 0; i < 40 && !clearsNet(ball, targetX, time, gravity); i++) time *= 1.05;
  return time;
}

function moveBall(state: GameState, events: GameEvent[]): void {
  const { ball } = state;
  const gravity = ballGravity(state.rally);
  const fromX = ball.x;
  // Intégration exacte : le ballon tombe pile où la frappe l'a visé.
  ball.x += ball.vx * DT;
  ball.z += ball.vz * DT;
  ball.y += ball.vy * DT - (gravity * DT * DT) / 2;
  ball.vy -= gravity * DT;

  const crossesNet = fromX !== 0 && fromX * ball.x <= 0;
  if (
    crossesNet &&
    ball.y < COURT.netHeight + BALL.radius * 0.5 &&
    Math.abs(ball.z) < COURT.halfWidth + 40
  ) {
    ball.x = Math.sign(fromX) * 2;
    ball.vx *= -0.15;
    ball.vz *= 0.4;
    events.push({ type: "net" });
  }

  if (ball.y > BALL.radius || ball.vy > 0) return;
  const impact = -ball.vy;
  ball.y = BALL.radius;
  ball.vy = impact < 80 ? 0 : impact * BALL.bounce;
  ball.vx *= BALL.grip;
  ball.vz *= BALL.grip;
  if (impact > 80) events.push({ type: "bounce", x: ball.x, z: ball.z, speed: impact });
  if (state.phase === "rally") judgeBounce(state, events);
}

function judgeBounce(state: GameState, events: GameEvent[]): void {
  const { ball, hitter } = state;
  const receiver = otherSide(hitter);
  if (state.lifts > 0) endPoint(state, hitter, "lift", events);
  else if (state.hasBounced) endPoint(state, hitter, "doubleBounce", events);
  else if (ball.x * attackDir(hitter) < 0) endPoint(state, receiver, "net", events);
  else if (!isInCourt(ball.x, ball.z)) endPoint(state, receiver, "out", events);
  else state.hasBounced = true;
}

function endPoint(state: GameState, side: Side, reason: PointReason, events: GameEvent[]): void {
  state.score[side]++;
  state.phase = "point";
  state.phaseTime = 0;
  state.lastPoint = { side, reason };
  events.push({ type: "point", side, reason });
}

function nextPoint(state: GameState, events: GameEvent[]): void {
  const [orange, blue] = state.score;
  const best = Math.max(orange, blue);
  const isWon =
    best >= RULES.hardCap ||
    (best >= RULES.pointsToWin && Math.abs(orange - blue) >= RULES.lead);
  if (isWon) {
    state.phase = "finished";
    state.winner = orange > blue ? 0 : 1;
    events.push({ type: "finished", winner: state.winner });
    return;
  }
  // Le service change tous les deux points.
  const isFirstServer = Math.floor((orange + blue) / 2) % 2 === 0;
  startServe(state, isFirstServer ? state.firstServer : otherSide(state.firstServer));
}
