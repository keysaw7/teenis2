import { expect, it } from "vitest";
import { parseInputs } from "@teenis2/shared";
import { InputQueue } from "../src/InputQueue.ts";

const input = (seq: number, kick = false) => ({ seq, moveX: 1, moveZ: 0, jump: false, kick,
  aim: kick ? { depth: 1, side: 0.5 } : null });

it("joue une commande par tick, dans l'ordre et une seule fois", () => {
  const queue = new InputQueue();
  queue.push([input(1), input(2)]);
  queue.push([input(2), input(1)]);
  queue.next();
  expect(queue.ack).toBe(1);
  queue.next();
  queue.next();
  expect(queue.ack).toBe(2);
  expect(queue.last.moveX).toBe(1);
});

it("arrête un joueur qui n'envoie plus rien", () => {
  const queue = new InputQueue();
  queue.push([input(1)]);
  for (let i = 0; i < 20; i++) queue.next();
  expect(queue.last.moveX).toBe(0);
});

it("rattrape un blocage du réseau sans perdre une frappe", () => {
  const queue = new InputQueue();
  queue.push(Array.from({ length: 30 }, (_, i) => input(i + 1, i === 5)));
  expect(queue.size).toBe(2);
  expect(queue.next()).toMatchObject({ kick: true, aim: { depth: 1, side: 0.5 } });
  expect(queue.ack).toBe(29);
});

it("refuse les commandes invalides", () => {
  expect(parseInputs("triche")).toEqual([]);
  expect(parseInputs([{ ...input(1), moveX: "triche" }, null, input(2)])).toHaveLength(1);
  expect(parseInputs(Array.from({ length: 500 }, (_, i) => input(i)))).toHaveLength(12);
});
