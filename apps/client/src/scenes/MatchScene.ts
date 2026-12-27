import * as Phaser from "phaser";
import { BALL, DEFAULT_SKIN, attackDir, canLift, otherSide } from "@teenis2/shared";
import type { GameEvent, GameState, Side } from "@teenis2/shared";
import { GameAudio } from "../audio/GameAudio.ts";
import { Controls } from "../input/Controls.ts";
import { chosenLevel } from "../level.ts";
import { LocalMatch } from "../match.ts";
import type { Match } from "../match.ts";
import type { OnlineSession } from "../online/OnlineSession.ts";
import { COLORS, TEAM_NAMES } from "../theme.ts";
import { BallView } from "../view/BallView.ts";
import { Hud } from "../view/Hud.ts";
import { AimMarker, LandingMarker } from "../view/LandingMarker.ts";
import { PlayerView } from "../view/PlayerView.ts";
import type { Reaction } from "../view/PlayerView.ts";
import { addButton, addMenuButton, addSoundButton } from "../view/button.ts";
import { CourtCamera } from "../view/camera.ts";
import { addCourt, addNet, dimCourt } from "../view/court.ts";
import { Effects } from "../view/Effects.ts";
import { isMapReady, loadMap, mapTexture } from "../view/maps.ts";
import { WORLD_VIEW } from "../view/screen.ts";
import { equippedSkin } from "../view/skins.ts";

const CENTER = WORLD_VIEW.width / 2;
/** Écart affiché entre le serveur et son ballon : sinon son corps le cache. */
const SERVE_OFFSET = 52;

export class MatchScene extends Phaser.Scene {
  private online: OnlineSession | null = null;
  private match!: Match;
  private isOver = false;
  private camera!: CourtCamera;
  private controls!: Controls;
  private players!: [PlayerView, PlayerView];
  private ball!: BallView;
  private marker!: LandingMarker;
  private aimMarker!: AimMarker;
  private hud!: Hud;
  private audio!: GameAudio;
  private effects!: Effects;
  private map!: string;
  private skins!: [string, string];
  private podium: PlayerView[] = [];
  private ballAngle = 0;
  private serveOffset = 0;

  constructor() {
    super("Match");
  }

  init({ online, map }: MatchData): void {
    this.online = online;
    this.map = map;
  }

  create(): void {
    this.audio = GameAudio.forScene(this);
    this.audio.enter("match", this.map);
    this.match = this.online?.match ?? new LocalMatch(chosenLevel());
    this.isOver = false;
    this.podium = [];
    const { mySide } = this.match;
    this.camera = new CourtCamera(mySide);
    this.effects = new Effects(this, this.camera);
    addSoundButton(this);
    this.drawMap();
    this.marker = new LandingMarker(this, this.camera);
    this.aimMarker = new AimMarker(this, this.camera);
    this.skins = [...(this.online?.status?.skins ?? [equippedSkin(), DEFAULT_SKIN])];
    // On se voit de dos, en bas de l'écran ; l'adversaire est en face.
    const player = (side: Side) =>
      new PlayerView(this, side, this.skins[side], side === mySide ? "dos" : "face");
    this.players = [player(0), player(1)];
    this.ball = new BallView(this);
    this.hud = new Hud(this, mySide);
    this.controls = new Controls(this, this.camera);
    addMenuButton(this, () => {
      this.online?.leave();
      this.scene.start("Menu");
    });
  }

  private drawMap(): void {
    const { map } = this;
    const decor = addCourt(this, map);
    const net = addNet(this, map);
    if (isMapReady(this, map)) return;
    // Connexion lente : le match commence dans le stade, puis la map prend sa place.
    loadMap(this, map, () => {
      if (!isMapReady(this, map)) return;
      decor.setTexture(mapTexture(this, map, "decor"));
      net.setTexture(mapTexture(this, map, "filet"));
      this.audio.enter("match", map);
    });
  }

  override update(_time: number, deltaMs: number): void {
    const delta = deltaMs / 1000;
    if (this.online) {
      const { match } = this.online;
      if (match && match !== this.match) {
        // Revanche acceptée : le serveur a lancé un nouveau match.
        this.scene.restart({ online: this.online, map: this.map } satisfies MatchData);
        return;
      }
      this.hud.notice(noticeOf(this.online));
    }
    for (const event of this.match.update(delta, this.controls.read())) this.onEvent(event);

    const { previous, current, official, alpha } = this.match;
    if (official.phase === "finished") {
      this.finish();
      const { mySide } = this.match;
      this.podium.forEach((player, index) => player.pose(
        CENTER + (index === 0 ? -210 : 210), 1190, 2.3, delta,
        reactionOf(official, index === 0 ? mySide : otherSide(mySide)),
      ));
      this.hud.update(official);
      return;
    }
    this.audio.movement(current, this.match.mySide, delta);
    this.effects.run(current, delta);
    // Au service tout le monde se replace : on n'interpole pas entre les deux positions.
    const t = previous.phase === "point" && current.phase === "serve" ? 1 : alpha;
    const mix = Phaser.Math.Linear;

    const { ball: a } = previous;
    const { ball: b } = current;
    const ballZ = mix(a.z, b.z, t);
    for (const side of [0, 1] as const) {
      const a = previous.players[side];
      const b = current.players[side];
      this.players[side].update(
        this.camera, b, mix(a.x, b.x, t), mix(a.y, b.y, t), mix(a.z, b.z, t), ballZ, delta,
        reactionOf(official, side),
      );
    }
    const spin = this.camera.lateral(b.vz) + Math.abs(b.vx) * 0.5;
    this.ballAngle += (spin / BALL.radius) * delta * 0.35;
    // Au service, le ballon est tenu à droite du serveur ; il rejoint sa vraie place dès la frappe.
    const { mySide } = this.match;
    const held = current.phase === "serve" ? SERVE_OFFSET : 0;
    this.serveOffset += (held - this.serveOffset) * (held ? 1 : Math.min(1, delta * 14));
    const right = this.camera.toWorld(current.server === mySide ? 1 : -1, 0).z;
    const me = current.players[mySide];
    const isClose = Math.abs(b.x - me.x) < 200 && (b.x - me.x) * attackDir(mySide) > -40;
    this.ball.update(
      this.camera, mix(a.x, b.x, t), mix(a.y, b.y, t), ballZ + right * this.serveOffset, this.ballAngle,
      isClose ? this.camera.depthOf(me.x) + 0.5 : 0,
    );
    this.marker.update(current);
    this.aimMarker.update(this.controls.aim);
    this.controls.showLift(canLift(current, this.match.mySide));
    this.hud.update(official);
  }

  private onEvent(event: GameEvent): void {
    this.audio.onMatchEvent(event, this.match.mySide);
    switch (event.type) {
      case "kick": {
        this.players[event.side].showKickContact();
        this.effects.shot(event.shot, event.x, event.y, event.z);
        if (event.shot === "smash") this.cameras.main.shake(160, 0.006);
        if (event.shot === "bicycle") this.cameras.main.shake(260, 0.011);
        break;
      }
      case "lift": {
        this.players[event.side].showKickContact();
        this.effects.shot("lift", event.x, event.y, event.z);
        break;
      }
      case "bounce": {
        this.effects.bounce(event.x, event.z);
        break;
      }
    }
  }

  private finish(): void {
    if (this.isOver) return;
    this.isOver = true;
    this.marker.hide();
    this.aimMarker.update(null);
    this.controls.hide();
    this.ball.hide();
    for (const player of this.players) player.hide();
    dimCourt(this, COLORS.ink, 0.5, 390);
    const { mySide } = this.match;
    this.podium = [mySide, otherSide(mySide)].map((side) =>
      new PlayerView(this, side, this.skins[side], "face"));
    addButton(this, CENTER, 1380, "REJOUER", COLORS.primary, () => {
      if (this.online) this.online.askRematch();
      else this.scene.restart({ online: null, map: this.map } satisfies MatchData);
    });
  }
}

export interface MatchData {
  /** null contre le bot. */
  online: OnlineSession | null;
  map: string;
}

/** Ce que le joueur doit savoir sur l'état du match en ligne. */
function noticeOf({ connection, status, side }: OnlineSession): string {
  if (status?.phase === "left") return "Ton ami a quitté le match";
  if (connection === "closed") return "Connexion perdue";
  if (connection === "lost") return "Connexion perdue, on te reconnecte…";
  switch (status?.phase) {
    case "countdown":
      return `Tu joues en ${TEAM_NAMES[side].toLowerCase()}, début dans ${status.countdown}`;
    case "paused":
      return "Ton ami a perdu la connexion, on l'attend…";
    case "finished":
      if (status.rematch[side]) return "En attente de ton ami…";
      return status.rematch[side === 0 ? 1 : 0] ? "Ton ami veut rejouer !" : "";
    default:
      return "";
  }
}

function reactionOf(state: GameState, side: Side): Reaction {
  if (state.phase === "finished") return state.winner === side ? "win" : "lose";
  if (state.phase === "point" && state.lastPoint) {
    return state.lastPoint.side === side ? "win" : "lose";
  }
  return null;
}
