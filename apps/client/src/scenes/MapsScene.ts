import * as Phaser from "phaser";
import { BOT_LEVELS } from "@teenis2/shared";
import { GameAudio } from "../audio/GameAudio.ts";
import { chooseLevel, chosenLevel, LEVEL_NAMES } from "../level.ts";
import { COLORS, textStyle } from "../theme.ts";
import { addMenuButton, addSoundButton } from "../view/button.ts";
import { addCourt, dimCourt } from "../view/court.ts";
import { chooseMap, arePreviewsReady, chosenMap, isMapReady, MAPS, previewKey, queueMap, queuePreviews } from "../view/maps.ts";
import { whenLoaded } from "../view/loader.ts";
import { areBotSkinsReady, isMatchReady, queueBotSkins, queueMatch } from "../view/packs.ts";
import { WORLD_VIEW } from "../view/screen.ts";
import { addTabs } from "../view/tabs.ts";
import type { LobbyData } from "./LobbyScene.ts";
import type { MatchData } from "./MatchScene.ts";

export interface MapsData {
  /** Vrai pour inviter un ami, faux pour jouer contre le bot. */
  isHost: boolean;
}

const CENTER = WORLD_VIEW.width / 2;
const CARD = { width: 506, height: 430, gapX: 24, gapY: 22, top: 420, columns: 2 };
const PREVIEW = { width: 486, height: 347 };

/** Choix du terrain, et du niveau du bot, avant un match : toucher une carte lance la suite. */
export class MapsScene extends Phaser.Scene {
  private isHost = false;
  private isLeaving = false;

  constructor() {
    super("Maps");
  }

  init({ isHost }: MapsData): void {
    this.isHost = isHost;
    this.isLeaving = false;
  }

  create(): void {
    addCourt(this);
    dimCourt(this, COLORS.ink, 0.6);
    const back = () => this.scene.start("Menu");
    addMenuButton(this, back);
    addSoundButton(this);
    this.input.keyboard?.once("keydown-ESC", back);
    const title = this.add.text(CENTER, 300, "Choisis le terrain", textStyle(92)).setOrigin(0.5).setDepth(500);
    if (!this.isHost) {
      title.setY(236).setFontSize(76);
      const levels = BOT_LEVELS.map((value) => (
        { value, label: LEVEL_NAMES[value].toUpperCase(), color: COLORS.primary }
      ));
      addTabs(this, CENTER, 348, levels, chosenLevel(), chooseLevel);
    }

    queuePreviews(this);
    whenLoaded(this, () => arePreviewsReady(this), () => this.addCards(title));
  }

  private addCards(title: Phaser.GameObjects.Text): void {
    MAPS.forEach(({ id, name }, index) => {
      const column = index % CARD.columns;
      const row = Math.floor(index / CARD.columns);
      const x = CENTER + (column - (CARD.columns - 1) / 2) * (CARD.width + CARD.gapX);
      const y = CARD.top + CARD.height / 2 + row * (CARD.height + CARD.gapY);
      const isLast = id === chosenMap();
      const card = this.add.container(x, y).setDepth(500);
      const panel = this.add.graphics();
      panel.fillStyle(isLast ? 0x26375c : 0x141d3d);
      panel.fillRoundedRect(-CARD.width / 2, -CARD.height / 2, CARD.width, CARD.height, 24);
      const image = this.add.image(0, -CARD.height / 2 + 10 + PREVIEW.height / 2, previewKey(id))
        .setDisplaySize(PREVIEW.width, PREVIEW.height);
      const border = this.add.graphics();
      border.lineStyle(isLast ? 8 : 4, isLast ? 0xffae42 : 0x3f4e74);
      border.strokeRoundedRect(-CARD.width / 2, -CARD.height / 2, CARD.width, CARD.height, 24);
      const label = this.add.text(0, CARD.height / 2 - 38, name, textStyle(54)).setOrigin(0.5);
      const hit = this.add.zone(0, 0, CARD.width, CARD.height).setInteractive({ useHandCursor: true });
      card.add([panel, image, border, label, hit]);
      hit.on("pointerdown", () => card.setScale(0.97));
      hit.on("pointerout", () => card.setScale(1));
      hit.on("pointerup", () => {
        card.setScale(1);
        if (this.isLeaving) return;
        this.isLeaving = true;
        GameAudio.forScene(this).click();
        chooseMap(id);
        title.setText("Chargement…");
        queueMap(this, id);
        queueMatch(this);
        if (!this.isHost) queueBotSkins(this);
        whenLoaded(this, () => this.isReady(id), () => this.next(id));
      });
    });
  }

  private isReady(map: string): boolean {
    return isMapReady(this, map) && isMatchReady(this) && (this.isHost || areBotSkinsReady(this));
  }

  private next(map: string): void {
    if (!this.scene.isActive()) return;
    if (this.isHost) this.scene.start("Lobby", { matchId: null } satisfies LobbyData);
    else this.scene.start("Match", { online: null, map } satisfies MatchData);
  }
}
