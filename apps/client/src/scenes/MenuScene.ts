import * as Phaser from "phaser";
import { DEFAULT_SKIN } from "@teenis2/shared";
import { GameAudio } from "../audio/GameAudio.ts";
import { Controls } from "../input/Controls.ts";
import { invitedMatch } from "../online/OnlineSession.ts";
import { COLORS } from "../theme.ts";
import { Effects } from "../view/Effects.ts";
import { BallView } from "../view/BallView.ts";
import { PlayerView } from "../view/PlayerView.ts";
import { addButton, addSoundButton, preloadButtons } from "../view/button.ts";
import { addCourt, dimCourt } from "../view/court.ts";
import { addLogo } from "../view/logo.ts";
import { preloadDefaultMap, unloadMaps } from "../view/maps.ts";
import { onScreen } from "../view/screen.ts";
import { equippedSkin, preloadSkins, unloadSkins } from "../view/skins.ts";
import type { LobbyData } from "./LobbyScene.ts";
import type { MapsData } from "./MapsScene.ts";

export class MenuScene extends Phaser.Scene {
  private players: PlayerView[] = [];
  private ball!: BallView;
  private readonly stage = { x: 0, y: 0 };

  constructor() {
    super("Menu");
  }

  preload(): void {
    unloadSkins(this);
    preloadSkins(this);
    unloadMaps(this);
    // Tout le reste n'est chargé qu'au premier passage.
    if (this.textures.exists("audio")) return;
    const bar = document.querySelector<HTMLProgressElement>("#loading progress");
    this.load.on("progress", (value: number) => {
      if (bar) bar.value = value;
    });
    GameAudio.forScene(this).preload(this);
    preloadDefaultMap(this);
    preloadButtons(this);
    Effects.preload(this);
    BallView.preload(this);
    Controls.preload(this);
  }

  create(): void {
    document.getElementById("loading")?.remove();
    this.players = [];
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
    this.players = [
      new PlayerView(this, 0, equippedSkin(), "face"),
      new PlayerView(this, 1, DEFAULT_SKIN, "face"),
    ];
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
      this.scene.start("Skins"), { width: wide, height: 144, font: 64 });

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
      skins.setPosition(x, y + 654);
    });
  }

  override update(_time: number, deltaMs: number): void {
    const { x, y } = this.stage;
    this.players.forEach((player, side) =>
      player.pose(x + (side === 0 ? -220 : 220), y, 2.45, deltaMs / 1000));
    if (this.players.length > 0) this.ball.pose(x, y - 30, 2.2);
  }
}
