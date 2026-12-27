import * as Phaser from "phaser";
import { GameAudio } from "../audio/GameAudio.ts";
import { invitedMatch } from "../online/OnlineSession.ts";
import { COLORS } from "../theme.ts";
import { BallView } from "../view/BallView.ts";
import { PortraitView } from "../view/PortraitView.ts";
import { addButton, addSoundButton } from "../view/button.ts";
import { addCourt, dimCourt } from "../view/court.ts";
import { onProgress, whenLoaded } from "../view/loader.ts";
import { addLogo } from "../view/logo.ts";
import { unloadMaps } from "../view/maps.ts";
import { isMenuReady, prepareRest, queueMenu } from "../view/packs.ts";
import { onScreen } from "../view/screen.ts";
import { equippedSkin, rivalSkin, unloadSkins } from "../view/skins.ts";
import type { LobbyData } from "./LobbyScene.ts";
import type { MapsData } from "./MapsScene.ts";

export class MenuScene extends Phaser.Scene {
  private portraits: PortraitView[] = [];
  private ball!: BallView;
  private readonly stage = { x: 0, y: 0 };

  constructor() {
    super("Menu");
  }

  create(): void {
    this.portraits = [];
    unloadSkins(this);
    unloadMaps(this);
    const bar = document.querySelector<HTMLProgressElement>("#loading progress");
    if (bar) onProgress(this, (value) => bar.value = value);
    queueMenu(this);
    whenLoaded(this, () => isMenuReady(this), () => this.show());
  }

  private show(): void {
    document.getElementById("loading")?.remove();
    prepareRest(this);
    const matchId = invitedMatch();
    if (matchId) {
      this.scene.start("Lobby", { matchId } satisfies LobbyData);
      return;
    }
    GameAudio.forScene(this).enter("menu");
    addSoundButton(this);
    addCourt(this);
    // Le décor passe en retrait : le nom du jeu et les boutons ressortent.
    dimCourt(this, COLORS.ink, 0.42);
    this.portraits = [new PortraitView(this, 0, equippedSkin()), new PortraitView(this, 1, rivalSkin())];
    this.ball = new BallView(this);

    const logo = addLogo(this).setDepth(500);
    const wide = 860;
    const play = addButton(this, 0, 0, "JOUER", COLORS.primary, () =>
      this.scene.start("Maps", { isHost: false } satisfies MapsData), { width: wide, height: 196, font: 98 });
    const small = { width: 426, height: 144, font: 60 };
    const invite = addButton(this, 0, 0, "INVITER", COLORS.secondary, () =>
      this.scene.start("Maps", { isHost: true } satisfies MapsData), small);
    const join = addButton(this, 0, 0, "REJOINDRE", COLORS.secondary, () => this.scene.start("Join"), small);
    const skins = addButton(this, 0, 0, "SKINS", COLORS.neutral, () =>
      this.scene.start("Skins"), small);
    const settings = addButton(this, 0, 0, "RÉGLAGES", COLORS.neutral, () => this.scene.start("Settings"), small);

    // Une seule colonne, centrée dans la hauteur visible.
    onScreen(this, ({ left, right, top, bottom }) => {
      const x = (left + right) / 2;
      const y = (top + bottom) / 2;
      logo.setPosition(x, y - 570);
      this.stage.x = x;
      this.stage.y = y + 110;
      play.setPosition(x, y + 300);
      invite.setPosition(x - 217, y + 490);
      join.setPosition(x + 217, y + 490);
      skins.setPosition(x - 217, y + 654);
      settings.setPosition(x + 217, y + 654);
    });
  }

  override update(_time: number, deltaMs: number): void {
    const { x, y } = this.stage;
    this.portraits.forEach((portrait, side) =>
      portrait.update(x + (side === 0 ? -220 : 220), y, 465, deltaMs / 1000));
    if (this.portraits.length > 0) this.ball.pose(x, y - 30, 2.2);
  }
}
