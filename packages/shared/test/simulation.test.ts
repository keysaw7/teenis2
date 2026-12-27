import { describe, expect, it } from "vitest";
import {
  BALL, COURT, NO_INPUT, PLAYER, RULES, TICK_RATE, aimPoint, botInput, createGame, isInCourt, parseInput, parseMap, parseSkin, step, shotFor,
} from "../src/index.ts";
import type { GameEvent, GameState, PlayerInput, Side } from "../src/index.ts";

const input = (over: Partial<PlayerInput> = {}): PlayerInput => ({ ...NO_INPUT, ...over });
const idle: [PlayerInput, PlayerInput] = [NO_INPUT, NO_INPUT];

/** Échange en cours : le bleu vient de frapper, le ballon est côté orange. */
function rally(ball: Partial<GameState["ball"]>): GameState {
  const game = createGame();
  game.phase = "rally";
  game.hitter = 1;
  game.rally = 1;
  game.ball = { x: -300, y: 300, z: 0, vx: 0, vy: 0, vz: 0, ...ball };
  return game;
}

function runUntil(game: GameState, type: GameEvent["type"]): GameEvent[] {
  const all: GameEvent[] = [];
  for (let i = 0; i < 600; i++) {
    const events = step(game, idle);
    all.push(...events);
    if (events.some((e) => e.type === type)) return all;
  }
  throw new Error(`événement « ${type} » jamais reçu`);
}

describe("service", () => {
  it("passe le filet et tombe dans le court, quelle que soit la visée", () => {
    for (const moveX of [-1, 0, 1]) {
      for (const moveZ of [-1, 0, 1]) {
        const game = createGame();
        for (let i = 0; i < TICK_RATE; i++) step(game, idle);
        expect(game.phase).toBe("serve");
        step(game, [input({ kick: true, moveX, moveZ }), NO_INPUT]);
        expect(game.phase).toBe("rally");
        const events = runUntil(game, "bounce");
        expect(events.some((e) => e.type === "net")).toBe(false);
        expect(game.ball.x).toBeGreaterThan(0);
        expect(isInCourt(game.ball.x, game.ball.z)).toBe(true);
        expect(game.ball.z * moveZ).toBeGreaterThanOrEqual(0);
        if (moveZ !== 0) expect(Math.abs(game.ball.z)).toBeGreaterThan(100);
      }
    }
  });

  it("part tout seul si le serveur attend trop", () => {
    const game = createGame();
    for (let i = 0; i <= RULES.serveLimit * TICK_RATE + 1; i++) step(game, idle);
    expect(game.phase).not.toBe("serve");
  });
});

describe("règles", () => {
  it("deux rebonds : point pour le frappeur", () => {
    const game = rally({});
    runUntil(game, "point");
    expect(game.lastPoint).toEqual({ side: 1, reason: "doubleBounce" });
    expect(game.score).toEqual([0, 1]);
  });

  it("dehors en longueur ou en largeur : faute du frappeur", () => {
    for (const ball of [{ x: -COURT.halfLength - 50 }, { z: COURT.halfWidth + 50 }]) {
      const game = rally(ball);
      runUntil(game, "point");
      expect(game.lastPoint).toEqual({ side: 0, reason: "out" });
    }
  });

  it("le filet arrête un ballon trop bas : faute du frappeur", () => {
    const game = rally({ x: 100, y: 60, vx: -900 });
    const events = runUntil(game, "point");
    expect(events.some((e) => e.type === "net")).toBe(true);
    expect(game.lastPoint).toEqual({ side: 0, reason: "net" });
  });

  it("gagne à 7 avec 2 points d'écart", () => {
    const end = (score: [number, number]) => {
      const game = rally({});
      game.score = score;
      runUntil(game, "point");
      for (let i = 0; i < 2 * TICK_RATE; i++) step(game, idle);
      return game;
    };
    expect(end([0, 6])).toMatchObject({ phase: "finished", winner: 1 });
    expect(end([6, 6]).phase).toBe("serve");
    expect(end([9, 9])).toMatchObject({ phase: "finished", winner: 1 });
  });
});

describe("joueurs", () => {
  it("se déplacent en longueur et en largeur sans passer le filet", () => {
    const game = rally({ y: 9000 });
    for (let i = 0; i < 3 * TICK_RATE; i++) {
      step(game, [input({ moveX: 1, moveZ: 1 }), input({ moveX: -1, moveZ: -1 })]);
    }
    expect(game.players[0].x).toBe(-PLAYER.netGap);
    expect(game.players[1].x).toBe(PLAYER.netGap);
    expect(game.players[0].z).toBe(COURT.halfWidth + COURT.marginZ);
    expect(game.players[1].z).toBe(-COURT.halfWidth - COURT.marginZ);
  });

  it("ralentissent pendant un saut, puis repartent aussitôt", () => {
    const game = rally({ y: 9000 });
    const me = game.players[0];
    const run = (jump: boolean) => step(game, [input({ moveZ: 1, jump }), NO_INPUT]);
    me.z = -300;
    for (let i = 0; i < 6; i++) run(false);
    expect(me.vz).toBe(PLAYER.runSpeed);
    for (let i = 0; i < 12; i++) run(true);
    expect(me.y).toBeGreaterThan(0);
    expect(me.vz).toBe(PLAYER.airSpeed);
    while (me.y > 0) run(false);
    for (let i = 0; i < 3; i++) run(false);
    expect(me.vz).toBe(PLAYER.runSpeed);
  });

  it("ne frappent pas un ballon hors de portée en largeur", () => {
    const kickFrom = (z: number) => {
      const game = rally({ y: 80, z: 200 });
      Object.assign(game.players[0], { x: -330, z });
      return step(game, [input({ kick: true }), NO_INPUT]).map((e) => e.type);
    };
    expect(kickFrom(0)).toEqual([]);
    expect(kickFrom(150)).toEqual(["kick"]);
  });

  it("smashent en l'air, plus vite qu'au sol", () => {
    const shot = (y: number, ballY: number) => {
      const game = rally({ y: ballY });
      Object.assign(game.players[0], { x: -330, y });
      const kick = step(game, [input({ kick: true }), NO_INPUT]).find((e) => e.type === "kick");
      return { shot: kick?.type === "kick" && kick.shot, speed: game.ball.vx };
    };
    const ground = shot(0, 90);
    const air = shot(130, 280);
    expect(ground.shot).toBe("kick");
    expect(air.shot).toBe("smash");
    expect(air.speed).toBeGreaterThan(ground.speed * 1.2);
  });
});

describe("visée", () => {
  const shoot = (aim: PlayerInput["aim"], from: Partial<GameState["ball"]> = {}) => {
    const game = rally({ x: -640, y: 90, ...from });
    Object.assign(game.players[0], { x: -660 });
    step(game, [input({ kick: true, aim, moveX: 1, moveZ: 1 }), NO_INPUT]);
    expect(game.hitter).toBe(0);
    const start = game.tick;
    const events = runUntil(game, "bounce");
    expect(events.some((e) => e.type === "net")).toBe(false);
    return { x: game.ball.x, z: game.ball.z, time: game.tick - start };
  };

  it("le ballon tombe sur le point visé, quel que soit le stick", () => {
    for (const depth of [0, 0.3, 0.6, 1]) {
      for (const side of [-1, 0, 1]) {
        const landing = shoot({ depth, side });
        const target = aimPoint(0, { depth, side });
        expect(Math.hypot(landing.x - target.x, landing.z - target.z)).toBeLessThan(25);
      }
    }
  });

  it("une amortie arrive plus tôt qu'un long tir", () => {
    const near = { x: -200, y: 90 };
    const run = (depth: number) => {
      const game = rally(near);
      Object.assign(game.players[0], { x: -220 });
      step(game, [input({ kick: true, aim: { depth, side: 0 } }), NO_INPUT]);
      return runUntil(game, "bounce") && game.tick;
    };
    expect(run(0)).toBeLessThan(run(1) * 0.85);
  });

  it("reste celle de l'appui quand le ballon arrive juste après", () => {
    const game = rally({ x: -330, y: 300, vy: -400 });
    Object.assign(game.players[0], { x: -330 });
    const events = step(game, [input({ kick: true, aim: { depth: 1, side: -1 } }), NO_INPUT]);
    expect(events).toEqual([]);
    for (let i = 0; i < 9 && game.hitter === 1; i++) step(game, [input({ moveZ: 1 }), NO_INPUT]);
    expect(game.hitter).toBe(0);
    expect(game.ball.vz).toBeLessThan(0);
  });
});

describe("coup de tête", () => {
  const shoot = (ball: Partial<GameState["ball"]>, over: Partial<PlayerInput> = {}) => {
    const game = rally(ball);
    Object.assign(game.players[0], { x: -330 });
    const kick = step(game, [input({ kick: true, ...over }), NO_INPUT]).find((e) => e.type === "kick");
    return { shot: kick?.type === "kick" ? kick.shot : null, game };
  };

  it("part tout seul quand le ballon est à hauteur de tête", () => {
    expect(shoot({ y: 80 }).shot).toBe("kick");
    expect(shoot({ y: 180 }).shot).toBe("head");
    expect(shoot({ y: 260 }).shot).toBe("head");
    expect(shoot({ y: 300 }).shot).toBeNull();
    expect(shoot({ y: 180, z: 140 }).shot).toBeNull();
  });

  it("en sautant, prend les ballons trop hauts pour un smash, vers le bas et dans le court", () => {
    const jump = (ballY: number, moveX: number, moveZ: number, x = -330) => {
      const game = rally({ x, y: ballY });
      Object.assign(game.players[0], { x, y: 110 });
      const kick = step(game, [input({ kick: true, moveX, moveZ }), NO_INPUT]).find((e) => e.type === "kick");
      return { shot: kick?.type === "kick" ? kick.shot : null, game };
    };
    expect(jump(250, 0, 0).shot).toBe("smash");
    expect(jump(420, 0, 0).shot).toBeNull();
    for (const x of [-60, -330, -650]) {
      for (const moveX of [-1, 0, 1]) {
        for (const moveZ of [-1, 0, 1]) {
          const { shot, game } = jump(350, moveX, moveZ, x);
          expect(shot).toBe("head");
          const events = runUntil(game, "bounce");
          expect(events.some((e) => e.type === "net")).toBe(false);
          expect(isInCourt(game.ball.x, game.ball.z)).toBe(true);
        }
      }
    }
  });

  it("renvoie plus vite que le pied, au-dessus du filet et dans le court", () => {
    for (const moveX of [-1, 0, 1]) {
      for (const moveZ of [-1, 0, 1]) {
        const { game } = shoot({ y: 180 }, { moveX, moveZ });
        const foot = shoot({ y: 130 }, { moveX, moveZ }).game;
        expect(game.ball.vx).toBeGreaterThan(foot.ball.vx * 1.15);
        const events = runUntil(game, "bounce");
        expect(events.some((e) => e.type === "net")).toBe(false);
        expect(isInCourt(game.ball.x, game.ball.z)).toBe(true);
      }
    }
  });
});

describe("levée et retournée", () => {
  const lifted = (over: Partial<PlayerInput> = {}, rallyLength = 1) => {
    const game = rally({ y: 70, vy: -100 });
    game.rally = rallyLength;
    Object.assign(game.players[0], { x: -330 });
    const events = step(game, [input({ jump: true, ...over }), NO_INPUT]);
    return { game, events };
  };

  it("le bouton de saut lève un ballon bas, et fait sauter sinon", () => {
    const { game, events } = lifted();
    expect(events.map((e) => e.type)).toEqual(["lift"]);
    expect(game.lifts).toBe(1);
    expect(game.players[0].y).toBe(0);
    const high = rally({ y: 200 });
    Object.assign(high.players[0], { x: -330 });
    expect(step(high, [input({ jump: true }), NO_INPUT])).toEqual([]);
    expect(high.players[0].y).toBeGreaterThan(0);
  });

  it("trois levées d'affilée au plus, puis le point est perdu si le ballon tombe", () => {
    const { game } = lifted();
    const lifts = () => {
      // Appuie à chaque fois que le ballon retombe aux jambes.
      while (game.ball.vy > 0 || game.ball.y > 110) step(game, idle);
      return step(game, [input({ jump: true }), NO_INPUT]).map((e) => e.type);
    };
    expect(lifts()).toEqual(["lift"]);
    expect(lifts()).toEqual(["lift"]);
    expect(game.lifts).toBe(3);
    expect(lifts()).toEqual([]);
    runUntil(game, "point");
    expect(game.lastPoint).toEqual({ side: 1, reason: "lift" });
  });

  it("un double appui ne gâche pas une levée : il faut que le ballon retombe", () => {
    const { game } = lifted();
    step(game, idle);
    expect(step(game, [input({ jump: true }), NO_INPUT])).toEqual([]);
    expect(game.lifts).toBe(1);
  });

  it("l'adversaire ne peut pas lever son propre tir", () => {
    const game = rally({ x: 300, y: 70 });
    Object.assign(game.players[1], { x: 330 });
    expect(step(game, [NO_INPUT, input({ jump: true })])).toEqual([]);
    expect(game.lifts).toBe(0);
  });

  it("flèche, flèche, frappe : une retournée plus rapide qu'un smash, dans le court", () => {
    for (const rallyLength of [1, 8, 25]) {
      for (const [moveX, moveZ] of [[0, 0], [1, 0], [-1, 0], [0, 1], [1, -1]] as const) {
        const { game } = lifted({}, rallyLength);
        while (game.ball.vy > 0 || game.ball.y > 350) step(game, idle);
        let shot: GameEvent | undefined;
        step(game, [input({ jump: true }), NO_INPUT]);
        for (let i = 0; i < 40 && !shot; i++) {
          const kick = game.ball.y - game.players[0].y < 190;
          shot = step(game, [input({ kick, moveX, moveZ }), NO_INPUT]).find((e) => e.type === "kick");
        }
        expect(shot).toMatchObject({ shot: "bicycle" });
        expect(game.lifts).toBe(0);
        const events = runUntil(game, "bounce");
        expect(events.some((e) => e.type === "net")).toBe(false);
        expect(isInCourt(game.ball.x, game.ball.z)).toBe(true);
      }
    }
  });

  it("retombe dans son camp même levé contre le filet ou vers l'extérieur", () => {
    for (const x of [-60, -760]) {
      const game = rally({ x, y: 60, z: 300, vx: 400 });
      Object.assign(game.players[0], { x, z: 320 });
      step(game, [input({ jump: true, moveX: x < -400 ? -1 : 1, moveZ: 1 }), NO_INPUT]);
      expect(game.lifts).toBe(1);
      const events = runUntil(game, "point");
      expect(events.some((e) => e.type === "net")).toBe(false);
      expect(game.ball.x).toBeLessThan(0);
    }
  });
});

describe("bots", () => {
  it("jouent un match complet et déterministe", () => {
    const run = () => {
      const game = createGame();
      while (game.phase !== "finished" && game.tick < 20 * 60 * TICK_RATE) {
        step(game, [botInput(game, 0), botInput(game, 1)]);
        expect(game.ball.y).toBeGreaterThanOrEqual(BALL.radius);
      }
      return game;
    };
    const game = run();
    expect(game.phase).toBe("finished");
    expect(run()).toEqual(game);
  });

  it.each([["easy", "medium"], ["medium", "hard"]] as const)("%s perd contre %s", (weak, strong) => {
    for (const side of [0, 1] as const) {
      const game = createGame();
      while (game.phase !== "finished" && game.tick < 20 * 60 * TICK_RATE) {
        const level = (s: Side) => (s === side ? strong : weak);
        step(game, [botInput(game, 0, level(0)), botInput(game, 1, level(1))]);
      }
      expect(game.winner).toBe(side);
    }
  });
});

describe("équité", () => {
  it("les deux côtés sont exactement symétriques", () => {
    const mirror = (i: PlayerInput): PlayerInput => ({ ...i, moveX: -i.moveX });
    const left = createGame(0);
    const right = createGame(1);
    for (let i = 0; i < 6 * TICK_RATE; i++) {
      const a = botInput(left, 0);
      const b = botInput(left, 1);
      step(left, [a, b]);
      step(right, [mirror(b), mirror(a)]);
      expect(right.ball.x).toBeCloseTo(-left.ball.x, 6);
      expect(right.players[1].x).toBeCloseTo(-left.players[0].x, 6);
      expect([...right.score].reverse()).toEqual(left.score);
    }
  });
});

describe("parseInput", () => {
  it("borne le déplacement et refuse les messages invalides", () => {
    const valid = { seq: 1, moveX: 0, moveZ: 50, jump: true, kick: false, aim: null };
    expect(parseInput(valid)?.moveZ).toBe(1);
    expect(parseInput({ ...valid, moveX: NaN })).toBeNull();
    expect(parseInput({ ...valid, jump: 1 })).toBeNull();
    expect(parseInput(null)).toBeNull();
    expect(parseInput({ ...valid, aim: { depth: 9, side: -9 } })?.aim).toEqual({ depth: 1, side: -1 });
    for (const aim of [undefined, 1, {}, { depth: "1", side: 0 }]) {
      expect(parseInput({ ...valid, aim })).toBeNull();
    }
  });
});

describe("parseSkin", () => {
  it("garde un nom simple et ignore les messages invalides", () => {
    expect(parseSkin({ skin: "volt" })).toBe("volt");
    for (const raw of [undefined, null, "volt", { skin: 1 }, { skin: "../x" }, { skin: "" }]) {
      expect(parseSkin(raw)).toBe("classic");
    }
  });
});

describe("parseMap", () => {
  it("garde un nom simple et ignore le reste", () => {
    expect(parseMap({ map: "plage" })).toBe("plage");
    for (const raw of [undefined, null, {}, { map: 3 }, { map: "../x" }]) expect(parseMap(raw)).toBe("stade");
  });
});

describe("rôle de chaque geste", () => {
  /** Ballon à portée, à `height` du sol, joueur aux pieds à `y`. */
  const at = (height: number, y: number, lifts = 0, x = -330) => {
    const game = rally({ x: x + 22, y: height });
    Object.assign(game.players[0], { x, y });
    game.lifts = lifts;
    return game;
  };
  const shots = (y: number, lifts: number) => {
    const found: (string | null)[] = [];
    for (let height = 0; height <= 450; height += 2) {
      const shot = shotFor(at(height, y, lifts), 0);
      if (shot !== found.at(-1)) found.push(shot);
    }
    return found.filter((shot) => shot !== null);
  };

  it("une seule zone par geste, de bas en haut, sans trou ni retour", () => {
    expect(shots(0, 0)).toEqual(["kick", "head"]);
    expect(shots(0, 1)).toEqual(["kick", "head"]);
    expect(shots(100, 0)).toEqual(["kick", "smash", "head"]);
    // Après une levée, sauter mène toujours à la retournée, jamais à la tête ni au smash.
    expect(shots(100, 1)).toEqual(["kick", "bicycle"]);
  });

  it("du plus lent au plus puissant : pied, tête, smash, retournée", () => {
    for (const x of [-600, -330, -120]) {
      const speed = (height: number, y: number, lifts = 0) => {
        const game = at(height, y, lifts, x);
        step(game, [input({ kick: true }), NO_INPUT]);
        return Math.hypot(game.ball.vx, game.ball.vz);
      };
      const foot = speed(80, 0);
      const heads = [speed(200, 0), speed(350, 120)];
      const smash = speed(270, 120);
      expect(Math.min(...heads)).toBeGreaterThan(foot * 1.15);
      expect(smash).toBeGreaterThan(Math.max(...heads) * 1.1);
      expect(speed(290, 120, 1)).toBeGreaterThan(smash * 1.2);
    }
  });
});
