import * as Phaser from "phaser";
import { DEFAULT_SKIN, otherSide } from "@teenis2/shared";
import type { Side } from "@teenis2/shared";
import { GameAudio } from "../audio/GameAudio.ts";
import { OnlineSession, forgetMatch } from "../online/OnlineSession.ts";
import { shareInvite } from "../online/share.ts";
import { COLORS, textStyle } from "../theme.ts";
import { PlayerView } from "../view/PlayerView.ts";
import { addButton, addMenuButton, addSoundButton } from "../view/button.ts";
import { addCourt, dimCourt } from "../view/court.ts";
import { chosenMap, isMapReady, loadMap } from "../view/maps.ts";
import { WORLD_VIEW } from "../view/screen.ts";
import { areOnlineSkinsReady, equippedSkin, loadOnlineSkins } from "../view/skins.ts";
import type { MatchData } from "./MatchScene.ts";

export interface LobbyData {
  /** Match à rejoindre, ou null pour en créer un. */
  matchId: string | null;
}

const CENTER = WORLD_VIEW.width / 2;

/** Temps laissé à la map de l'hôte et aux tenues pour arriver, en ms. Le décompte du match dure 3 s. */
const MAP_WAIT = 1500;

/** Crée ou rejoint un match, puis attend l'autre joueur. */
export class LobbyScene extends Phaser.Scene {
  private matchId: string | null = null;
  private session: OnlineSession | null = null;
  /** Repère de la dernière tentative : une réponse tardive est ignorée. */
  private attempt: object | null = null;
  private players!: [PlayerView, PlayerView];
  private title!: Phaser.GameObjects.Text;
  private code!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private action: Phaser.GameObjects.Container | null = null;
  /** Heure à laquelle le match était prêt à commencer. */
  private readyAt: number | null = null;
  private requestedMap: string | null = null;

  constructor() {
    super("Lobby");
  }

  init({ matchId }: LobbyData): void {
    this.matchId = matchId;
    this.session = null;
    this.action = null;
    this.readyAt = null;
    this.requestedMap = null;
  }

  create(): void {
    GameAudio.forScene(this).enter("menu");
    // L'hôte attend déjà sur sa map ; l'invité découvre la sienne au début du match.
    const map = this.matchId ? undefined : chosenMap();
    addCourt(this, map);
    dimCourt(this, COLORS.ink, 0.42);
    addSoundButton(this);
    addMenuButton(this, () => {
      if (this.session) this.session.leave();
      else forgetMatch();
      this.scene.start("Menu");
    });
    // L'hôte joue en orange, son invité en bleu.
    const mySide: Side = this.matchId ? 1 : 0;
    this.players = [
      new PlayerView(this, mySide, equippedSkin(), "face"),
      new PlayerView(this, otherSide(mySide), DEFAULT_SKIN, "face"),
    ];
    loadOnlineSkins(this);
    this.title = this.add.text(CENTER, 290, "", textStyle(66)).setOrigin(0.5).setDepth(500);
    this.code = this.add.text(CENTER, 460, "", textStyle(230)).setOrigin(0.5).setDepth(500);
    this.hint = this.add.text(CENTER, 1500, "", textStyle(48)).setOrigin(0.5).setDepth(500)
      .setAlign("center").setWordWrapWidth(900);
    void this.connect();
  }

  override update(time: number, deltaMs: number): void {
    this.players.forEach((player, index) =>
      player.pose(CENTER + (index === 0 ? -210 : 210), 1130, 2.45, deltaMs / 1000));
    const { session } = this;
    if (!session) return;
    const { map } = session;
    if (session.status && this.requestedMap !== map) {
      this.requestedMap = map;
      loadMap(this, map, () => {});
    }
    if (session.match) {
      this.readyAt ??= time;
      const isReady = isMapReady(this, map) && areOnlineSkinsReady(this);
      if (!isReady && time - this.readyAt < MAP_WAIT) return;
      this.scene.start("Match", { online: session, map } satisfies MatchData);
    } else if (session.connection === "closed" || session.status?.phase === "left") {
      session.leave();
      this.session = null;
      this.fail("Le match a été interrompu", null);
    } else if (session.connection === "lost") {
      this.title.setText("Reconnexion…");
    } else if (session.status) {
      this.title.setText("En attente de ton ami…");
    }
  }

  private async connect(): Promise<void> {
    const attempt = {};
    this.attempt = attempt;
    this.title.setText("Connexion…");
    this.hint.setText("");
    this.setAction(null);
    try {
      const session = await OnlineSession.open(this.matchId);
      // Le joueur est revenu au menu entre-temps.
      if (this.attempt !== attempt || !this.scene.isActive()) {
        session.leave();
        return;
      }
      this.session = session;
      this.code.setText(session.code);
      this.setAction("ENVOYER L'INVITATION", () => void this.share(session));
      this.hint.setText("Dans le jeu, ton ami touche REJOINDRE et tape ce code");
    } catch (error) {
      if (this.attempt !== attempt || !this.scene.isActive()) return;
      // Le serveur répond avec un code quand le match est complet ou terminé.
      const isRefused = this.matchId !== null && isRefusal(error);
      if (isRefused) {
        this.fail("Aucun match libre avec ce code", null);
        this.setAction("AUTRE CODE", () => this.scene.start("Join"));
      }
      else this.fail("Serveur injoignable", this.matchId);
    }
  }

  private fail(message: string, retryId: string | null): void {
    this.matchId = retryId;
    if (!retryId) forgetMatch();
    this.title.setText(message);
    this.code.setText("");
    this.hint.setText("");
    const label = message === "Serveur injoignable" ? "RÉESSAYER" : "NOUVEAU MATCH";
    this.setAction(label, () => void this.connect());
  }

  private async share(session: OnlineSession): Promise<void> {
    const isCopied = await shareInvite(session.code, session.link);
    if (isCopied && this.scene.isActive()) this.hint.setText("Lien copié, envoie-le à ton ami");
  }

  private setAction(label: string | null, onClick = () => {}): void {
    this.action?.destroy();
    this.action = label
      ? addButton(this, CENTER, 1310, label, COLORS.secondary, onClick, { width: 860, font: 68 })
      : null;
  }
}

/** Codes de Colyseus pour un match introuvable, complet ou expiré. */
const isRefusal = (error: unknown): boolean =>
  typeof error === "object" && error !== null && "code" in error &&
  typeof error.code === "number" && error.code >= 520 && error.code < 530;
