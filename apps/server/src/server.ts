import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { DuelRoom } from "./DuelRoom.ts";

export function createServer(): Server {
  const server = new Server({ transport: new WebSocketTransport() });
  server.define(DuelRoom.roomName, DuelRoom);
  return server;
}
