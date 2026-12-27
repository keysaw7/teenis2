import * as Phaser from "phaser";
import { CODE_LENGTH } from "@teenis2/shared";
import { COLORS, textStyle } from "../theme.ts";
import { addButton, addMenuButton, addSoundButton } from "../view/button.ts";
import { addCourt, dimCourt } from "../view/court.ts";
import { WORLD_VIEW } from "../view/screen.ts";
import type { LobbyData } from "./LobbyScene.ts";

const CENTER = WORLD_VIEW.width / 2;
const ERASE = "EFFACER";
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", ERASE];

/** Pavé pour taper le code d'un ami, sans ouvrir le clavier du téléphone. */
export class JoinScene extends Phaser.Scene {
  private code = "";
  private display!: Phaser.GameObjects.Text;

  constructor() {
    super("Join");
  }

  create(): void {
    this.code = "";
    addCourt(this);
    dimCourt(this, COLORS.ink, 0.5);
    addSoundButton(this);
    addMenuButton(this, () => this.scene.start("Menu"));
    this.add.text(CENTER, 290, "Tape le code de ton ami", textStyle(66)).setOrigin(0.5).setDepth(500);
    this.display = this.add.text(CENTER, 460, "", textStyle(190)).setOrigin(0.5).setDepth(500);
    this.show();

    KEYS.forEach((key, i) => {
      if (!key) return;
      const x = CENTER + ((i % 3) - 1) * 316;
      const y = 730 + Math.floor(i / 3) * 210;
      const isErase = key === ERASE;
      addButton(this, x, y, key, isErase ? COLORS.neutral : COLORS.secondary, () => this.press(key), {
        width: 306, height: 186, font: isErase ? 50 : 104,
      });
    });
    this.input.keyboard?.on("keydown", (event: KeyboardEvent) => {
      if (/^\d$/.test(event.key)) this.press(event.key);
      else if (event.key === "Backspace") this.press(ERASE);
    });
  }

  private press(key: string): void {
    if (key === ERASE) this.code = this.code.slice(0, -1);
    else if (this.code.length < CODE_LENGTH) this.code += key;
    this.show();
    if (this.code.length === CODE_LENGTH) {
      this.scene.start("Lobby", { matchId: this.code } satisfies LobbyData);
    }
  }

  private show(): void {
    this.display.setText([...this.code.padEnd(CODE_LENGTH, "–")].join(" "));
  }
}
