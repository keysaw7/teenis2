import type { Room } from "@colyseus/sdk";
import { DEFAULT_MAP, DEFAULT_SERVER_PORT, DUEL_ROOM, MSG } from "@teenis2/shared";
import type { CreateOptions, ReadyMessage, Side, SnapshotMessage, StatusMessage, WelcomeMessage } from "@teenis2/shared";
import { chosenMap } from "../view/maps.ts";
import { equippedSkin } from "../view/skins.ts";
import { OnlineMatch } from "./OnlineMatch.ts";

const SAVED = "teenis2.match";
const PARAM = "match";
const serverUrl = () =>
  import.meta.env.VITE_SERVER_URL ?? `http://${location.hostname}:${DEFAULT_SERVER_PORT}`;

/** Le match demandé par l'adresse de la page, s'il y en a un. */
export const invitedMatch = (): string | null => new URLSearchParams(location.search).get(PARAM);

export function forgetMatch(): void {
  history.replaceState(null, "", location.pathname);
  try {
    localStorage.removeItem(SAVED);
  } catch { /* Stockage privé indisponible. */ }
}

/** Notre place dans un match en ligne, conservée pendant les coupures et les revanches. */
export class OnlineSession {
  side: Side = 0;
  status: StatusMessage | null = null;
  match: OnlineMatch | null = null;
  /** lost : reconnexion en cours. closed : la place est perdue. */
  connection: "ok" | "lost" | "closed" = "ok";
  private seq = 0;

  /** Crée un match sur la map choisie, ou rejoint celui de l'invitation. */
  static async open(matchId: string | null): Promise<OnlineSession> {
    const { Client } = await import("@colyseus/sdk");
    const client = new Client(serverUrl());
    if (!matchId) {
      const options: CreateOptions = { map: chosenMap() };
      return new OnlineSession(await client.create(DUEL_ROOM, options));
    }
    // Page rechargée en plein match : on reprend sa place.
    const token = savedToken(matchId);
    if (token) {
      try {
        return new OnlineSession(await client.reconnect(token));
      } catch { /* La place a expiré : on tente de rejoindre normalement. */ }
    }
    return new OnlineSession(await client.joinById(matchId));
  }

  private constructor(private readonly room: Room) {
    // Le joueur quitte souvent l'appli aussitôt pour envoyer le lien.
    Object.assign(room.reconnection, { minUptime: 0, maxRetries: 60, maxDelay: 2000 });
    this.save();
    room.onMessage(MSG.welcome, ({ side }: WelcomeMessage) => {
      this.side = side;
      this.connection = "ok";
      this.save();
    });
    room.onMessage(MSG.status, (status: StatusMessage) => {
      if (status.game !== this.status?.game) this.match = null;
      this.status = status;
      this.syncMatch();
    });
    room.onMessage(MSG.snapshot, (snapshot: SnapshotMessage) => {
      // Après un rechargement de la page, on reprend la numérotation là où elle en était.
      this.seq = Math.max(this.seq, snapshot.acks[this.side]);
      this.match ??= new OnlineMatch(
        this.side,
        () => ++this.seq,
        (inputs) => room.send(MSG.inputs, inputs),
      );
      this.match.receive(snapshot);
      this.syncMatch();
    });
    const ready: ReadyMessage = { skin: equippedSkin() };
    room.onReconnect(() => room.send(MSG.ready, ready));
    room.onDrop(() => {
      this.connection = "lost";
      this.syncMatch();
    });
    room.onLeave(() => {
      this.connection = "closed";
      this.syncMatch();
    });
    room.send(MSG.ready, ready);
  }

  /** À taper dans le jeu pour rejoindre ce match. */
  get code(): string {
    return this.room.roomId;
  }

  /** Décor choisi par l'hôte. */
  get map(): string {
    return this.status?.map ?? DEFAULT_MAP;
  }

  get link(): string {
    return `${location.origin}/?${PARAM}=${this.room.roomId}`;
  }

  askRematch(): void {
    this.room.send(MSG.rematch);
  }

  leave(): void {
    forgetMatch();
    void this.room.leave();
  }

  private syncMatch(): void {
    if (!this.match) return;
    const isRunning = this.connection === "ok" && this.status?.phase === "playing";
    if (isRunning) this.match.isRunning = true;
    else this.match.stop();
  }

  private save(): void {
    history.replaceState(null, "", `/?${PARAM}=${this.room.roomId}`);
    try {
      localStorage.setItem(
        SAVED, JSON.stringify({ id: this.room.roomId, token: this.room.reconnectionToken }),
      );
    } catch { /* Stockage privé indisponible. */ }
  }
}

function savedToken(matchId: string): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED) ?? "null");
    return saved?.id === matchId ? saved.token : null;
  } catch {
    return null;
  }
}
