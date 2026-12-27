import type * as Phaser from "phaser";
import { otherSide } from "@teenis2/shared";
import type { GameState, PointReason, Side } from "@teenis2/shared";
import { COLORS, TEAM_NAMES, TEAM_TEXT, displayStyle, textStyle } from "../theme.ts";
import { WORLD_VIEW, onScreen } from "./screen.ts";
import { drawSlab } from "./slab.ts";

const CENTER = WORLD_VIEW.width / 2;
const REASONS: Record<PointReason, string> = {
  doubleBounce: "Deux rebonds",
  out: "Dehors",
  net: "Dans le filet",
  lift: "Levée non renvoyée",
};
const SCORE = { width: 158, height: 84, gap: 4 } as const;

/** Score en haut (le mien à gauche), annonces au milieu, messages au-dessus des pouces. */
export class Hud {
  private readonly scores: [Phaser.GameObjects.Text, Phaser.GameObjects.Text];
  private readonly info: Phaser.GameObjects.Text;
  private readonly banner: Phaser.GameObjects.Text;
  private readonly detail: Phaser.GameObjects.Text;
  private readonly message: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, mySide: Side) {
    const panel = scene.add.graphics();
    const score = (side: Side) => {
      const x = (side === mySide ? -1 : 1) * (SCORE.width + SCORE.gap) / 2;
      drawSlab(panel, x, 0, SCORE.width, SCORE.height, COLORS.teams[side], 8);
      return scene.add.text(x, 0, "0", displayStyle(70)).setOrigin(0.5);
    };
    this.scores = [score(0), score(1)];
    this.info = scene.add.text(0, 64, "", textStyle(32)).setOrigin(0.5);
    const board = scene.add.container(CENTER, 0, [panel, ...this.scores, this.info]).setDepth(400);
    onScreen(scene, ({ top }) => board.setY(top + 60));

    const text = (y: number, size: number) =>
      scene.add.text(CENTER, y, "", textStyle(size)).setOrigin(0.5).setDepth(480);
    this.banner = text(560, 116);
    this.detail = text(672, 56);
    this.message = text(850, 46).setAlign("center").setWordWrapWidth(960);
  }

  /** Message sur la connexion ou l'adversaire, vide le reste du temps. */
  notice(message: string): void {
    this.message.setText(message);
  }

  update(state: GameState): void {
    this.scores.forEach((score, side) => score.setText(String(state.score[side as Side])));
    this.info.setText(
      state.phase === "finished" ? "Score final" :
        state.phase === "serve" ? `Service ${TEAM_NAMES[state.server]}` : `Échange ${state.rally}`,
    );

    const { phase, winner, lastPoint } = state;
    if (phase === "finished" && winner !== null) {
      this.show(`${TEAM_NAMES[winner]} gagne !`, `${state.score[winner]} – ${state.score[otherSide(winner)]}`, winner);
    } else if (phase === "point" && lastPoint) {
      this.show(`Point ${TEAM_NAMES[lastPoint.side]} !`, REASONS[lastPoint.reason], lastPoint.side);
    } else {
      this.show("", "", 0);
    }
  }

  private show(title: string, detail: string, side: Side): void {
    this.banner.setText(title).setColor(TEAM_TEXT[side]);
    this.detail.setText(detail);
  }
}
