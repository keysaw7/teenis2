import * as Phaser from "phaser";
import { otherSide } from "@teenis2/shared";
import type { Side } from "@teenis2/shared";
import { GameAudio } from "../audio/GameAudio.ts";
import { OnlineSession, forgetMatch } from "../online/OnlineSession.ts";
import { shareInvite } from "../online/share.ts";
import { COLORS, textStyle } from "../theme.ts";
import { PortraitView } from "../view/PortraitView.ts";
import { addButton, addMenuButton, addSoundButton } from "../view/button.ts";
import { addCourt, dimCourt } from "../view/court.ts";
import { isSettled, startLoading } from "../view/loader.ts";
import { chosenMap, isMapReady, queueMap } from "../view/maps.ts";
import { isMatchReady, queueMatch } from "../view/packs.ts";
import { WORLD_VIEW } from "../view/screen.ts";
import { SKINS, equippedSkin, isSkinReady, queueSkin, rivalSkin } from "../view/skins.ts";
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
  private portraits!: [PortraitView, PortraitView];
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
    this.portraits = [
      new PortraitView(this, mySide, equippedSkin()), new PortraitView(this, otherSide(mySide), rivalSkin()),
    ];
    // La tenue de l'ami n'est connue qu'à son arrivée : on prépare toutes celles qu'il peut porter.
    queueMatch(this);
    queueSkin(this, equippedSkin(), mySide, "dos");
    for (const { id } of SKINS) queueSkin(this, id, otherSide(mySide), "face");
    startLoading(this);
    this.title = this.add.text(CENTER, 290, "", textStyle(66)).setOrigin(0.5).setDepth(500);
    this.code = this.add.text(CENTER, 460, "", textStyle(230)).setOrigin(0.5).setDepth(500);
    this.hint = this.add.text(CENTER, 1500, "", textStyle(48)).setOrigin(0.5).setDepth(500)
      .setAlign("center").setWordWrapWidth(900);
    void this.connect();
  }

  override update(time: number, deltaMs: number): void {
    this.portraits.forEach((portrait, index) =>
      portrait.update(CENTER + (index === 0 ? -210 : 210), 1130, 465, deltaMs / 1000));
    const { session } = this;
    if (!session) return;
    const { map } = session;
    if (session.status && this.requestedMap !== map) {
      this.requestedMap = map;
      queueMap(this, map);
      startLoading(this);
    }
    if (session.match) {
      this.readyAt ??= time;
      if (!isSettled(this, () => isMatchReady(this))) return;
      if (!this.isDressed(session) && time - this.readyAt < MAP_WAIT) return;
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

  /** Vrai quand la map et les tenues du match peuvent s'afficher. */
  private isDressed({ side, status, map }: OnlineSession): boolean {
    const rival = otherSide(side);
    return isMapReady(this, map) && isSkinReady(this, equippedSkin(), side, "dos") &&
      (!status || isSkinReady(this, status.skins[rival], rival, "face"));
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
