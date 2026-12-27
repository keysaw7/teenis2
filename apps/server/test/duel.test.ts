import { Client } from "@colyseus/sdk";
import type { Room } from "@colyseus/sdk";
import { afterAll, beforeAll, expect, it } from "vitest";
import { DUEL_ROOM, MSG, PLAYER } from "@teenis2/shared";
import type { Side, SnapshotMessage, StatusMessage } from "@teenis2/shared";
import { createServer } from "../src/server.ts";

const PORT = 25670;
const URL = `http://localhost:${PORT}`;
const server = createServer();

beforeAll(() => server.listen(PORT));
afterAll(() => server.gracefullyShutdown(false));

/** Retient les derniers messages reçus par un joueur. */
function watch(room: Room, ready?: unknown) {
  const seen: { side?: Side; status?: StatusMessage; snapshot?: SnapshotMessage } = {};
  room.reconnection.minUptime = 0;
  room.onMessage(MSG.welcome, ({ side }) => (seen.side = side));
  room.onMessage(MSG.status, (status) => (seen.status = status));
  room.onMessage(MSG.snapshot, (snapshot) => (seen.snapshot = snapshot));
  room.onReconnect(() => room.send(MSG.ready, ready));
  room.send(MSG.ready, ready);
  return seen;
}
const until = (read: () => unknown, value: unknown, timeout = 6000) =>
  expect.poll(read, { timeout, interval: 20 }).toBe(value);

it("un match par invitation, avec coupure, retour puis départ", async () => {
  const host = await new Client(URL).create(DUEL_ROOM, { map: "plage" });
  expect(host.roomId).toMatch(/^\d{4}$/);
  const a = watch(host, { skin: "volt" });
  await until(() => a.status?.phase, "waiting");
  const guest = await new Client(URL).joinById(host.roomId);
  const b = watch(guest, { skin: "eclipse" });
  await until(() => b.status?.phase, "countdown");
  await until(() => a.status?.phase, "countdown");
  expect([a.status?.skins, b.status?.skins]).toEqual([["volt", "eclipse"], ["volt", "eclipse"]]);
  expect([a.side, b.side]).toEqual([0, 1]);
  expect([a.status?.map, b.status?.map]).toEqual(["plage", "plage"]);
  await expect(new Client(URL).joinById(host.roomId)).rejects.toMatchObject({ code: 522 });

  await until(() => a.status?.phase, "playing");
  const run = Array.from({ length: 10 }, (_, i) => (
    { seq: i + 1, moveX: -1, moveZ: 0, jump: false, kick: false, aim: null }));
  guest.send(MSG.inputs, "triche");
  guest.send(MSG.inputs, run.slice(0, 5));
  await until(() => a.snapshot?.acks[1], 5);
  expect(a.snapshot!.state.players[1].x).toBeLessThan(PLAYER.spawnX);
  expect(a.snapshot!.state.players[1].x).toBeGreaterThan(0);

  // Coupure : le match s'arrête, puis reprend après un décompte.
  void guest.leave(false);
  await until(() => a.status?.phase, "paused");
  const frozen = a.snapshot!.state.tick;
  await until(() => a.status?.phase, "countdown");
  expect(a.snapshot!.state.tick - frozen).toBeLessThan(5);
  await until(() => b.status?.phase, "playing");

  await guest.leave();
  await until(() => a.status?.phase, "left");
  await host.leave();
}, 25_000);

it("l'hôte peut quitter l'appli pour envoyer le lien, puis reprendre sa place", async () => {
  const host = await new Client(URL).create(DUEL_ROOM);
  watch(host);
  const token = host.reconnectionToken;
  host.reconnection.enabled = false;
  void host.leave(false);

  const guest = await new Client(URL).joinById(host.roomId);
  const b = watch(guest);
  await until(() => b.status?.phase, "waiting");
  expect(b.status?.map).toBe("stade");
  const back = await new Client(URL).reconnect(token);
  const a = watch(back);
  await until(() => a.status?.phase, "countdown");
  expect([a.side, b.side]).toEqual([0, 1]);
  await back.leave();
  await guest.leave();
}, 15_000);
