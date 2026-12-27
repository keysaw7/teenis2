import { expect, it } from "vitest";
import { DT, SNAPSHOT_EVERY, botInput, createGame, step } from "@teenis2/shared";
import type { GameEvent, InputMessage, SnapshotMessage, TimedEvent } from "@teenis2/shared";
import { InputQueue } from "../../server/src/InputQueue.ts";
import { OnlineMatch } from "../src/online/OnlineMatch.ts";

/** Joue un match entier entre deux téléphones, avec `delay(i)` ticks de réseau par trajet. */
function playMatch(delay: (tick: number) => number) {
  const game = createGame();
  const queues = [new InputQueue(), new InputQueue()] as const;
  const official: GameEvent[] = [];
  const heard: [GameEvent[], GameEvent[]] = [[], []];
  let events: TimedEvent[] = [];
  let now = 0;
  let net: { at: number; run: () => void }[] = [];
  // Comme TCP : jamais dans le désordre.
  const lastAt = new Map<string, number>();
  const post = (route: string, run: () => void) => {
    const at = Math.max(now + delay(now), lastAt.get(route) ?? 0);
    lastAt.set(route, at);
    net.push({ at, run });
  };
  const matches = ([0, 1] as const).map((side) => {
    let seq = 0;
    return new OnlineMatch(side, () => ++seq, (inputs: InputMessage[]) =>
      post(`up${side}`, () => queues[side].push(inputs)));
  });
  const broadcast = () => {
    const snapshot: SnapshotMessage = structuredClone({
      state: game, events, acks: [queues[0].ack, queues[1].ack],
      inputs: [queues[0].last, queues[1].last], buffered: [queues[0].size, queues[1].size],
    });
    events = [];
    matches.forEach((match, side) => post(`down${side}`, () => {
      match.receive(structuredClone(snapshot));
      match.isRunning = true;
    }));
  };
  broadcast();

  const jumps: number[] = [];
  for (; now < 60 * 400; now++) {
    const due = net.filter((m) => m.at <= now);
    net = net.filter((m) => m.at > now);
    for (const message of due) message.run();

    matches.forEach((match, i) => {
      const side = i as 0 | 1;
      const before = structuredClone(match.current);
      heard[side].push(...match.update(DT, botInput(match.current, side)));
      const { current } = match;
      if (current.phase === before.phase && current.phase !== "serve") {
        const a = before.players[side];
        const b = current.players[side];
        jumps.push(Math.hypot(a.x - b.x, a.z - b.z));
      }
    });

    if (game.winner !== null) continue;
    const stepped = step(game, [queues[0].next(), queues[1].next()]);
    official.push(...stepped);
    events.push(...stepped.map((event) => ({ tick: game.tick, event })));
    if (game.winner !== null || game.tick % SNAPSHOT_EVERY === 0) broadcast();
    if (matches.every((match) => match.official.phase === "finished")) break;
  }
  return { game, matches, official, heard, jumps };
}

/** Un match entier demande beaucoup de calcul : large marge pour les machines de déploiement lentes. */
const MATCH_TIMEOUT = 30_000;

const count = (events: GameEvent[], type: GameEvent["type"]) =>
  events.filter((event) => event.type === type).length;

it.each<[string, (tick: number) => number]>([
  ["Wi-Fi", () => 1],
  ["4G", (tick) => 3 + (tick % 7 === 0 ? 3 : tick % 3)],
  ["réseau instable", (tick) => (tick % 400 < 30 ? 30 - (tick % 400) : 6)],
])("les deux joueurs vivent le même match : %s", (_name, delay) => {
  const { game, matches, official, heard, jumps } = playMatch(delay);
  expect(game.phase).toBe("finished");
  for (const side of [0, 1] as const) {
    expect(matches[side]!.official.score).toEqual(game.score);
    expect(count(heard[side], "point")).toBe(count(official, "point"));
    expect(count(heard[side], "finished")).toBe(1);
    // Chaque bruit s'entend une fois, à de rares corrections près.
    const kicks = count(official, "kick");
    expect(Math.abs(count(heard[side], "kick") - kicks)).toBeLessThanOrEqual(Math.ceil(kicks * 0.1));
    expect(count(heard[side], "bounce")).toBeLessThanOrEqual(count(official, "bounce") * 1.1);
  }
  // Son propre joueur avance sans à-coup : la course fait 9 unités par image.
  expect(jumps.filter((jump) => jump > 14).length / jumps.length).toBeLessThan(0.01);
}, MATCH_TIMEOUT);

it("sa propre frappe part tout de suite, sans attendre le serveur", () => {
  const sent: InputMessage[] = [];
  let seq = 0;
  const match = new OnlineMatch(0, () => ++seq, (inputs) => sent.push(...inputs));
  const idle = { moveX: 0, moveZ: 0, jump: false, kick: false, aim: null };
  const state = createGame();
  state.phaseTime = 1;
  match.receive({ state, events: [], acks: [0, 0], inputs: [idle, idle], buffered: [2, 0] });
  match.isRunning = true;
  const events = match.update(DT * 1.01, { ...idle, kick: true });
  expect(events).toMatchObject([{ type: "kick", side: 0 }]);
  expect(sent).toHaveLength(1);

  // Le serveur se tait : on finit par attendre au lieu d'inventer la suite.
  for (let i = 0; i < 200; i++) match.update(DT, idle);
  expect(match.current.tick).toBeLessThan(50);
});
