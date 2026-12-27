import * as Phaser from "phaser";
import "@fontsource/fredoka/latin-700.css";
import "@fontsource/kanit/latin-900-italic.css";
import { JoinScene } from "./scenes/JoinScene.ts";
import { LobbyScene } from "./scenes/LobbyScene.ts";
import { MapsScene } from "./scenes/MapsScene.ts";
import { MatchScene } from "./scenes/MatchScene.ts";
import { MenuScene } from "./scenes/MenuScene.ts";
import { SettingsScene } from "./scenes/SettingsScene.ts";
import { SkinsScene } from "./scenes/SkinsScene.ts";
import { DISPLAY_FONT, FONT } from "./theme.ts";
import { LoaderScene } from "./view/loader.ts";
import { fillScreen, gameSize } from "./view/screen.ts";

// Phaser dessine les textes une fois pour toutes : les polices doivent être prêtes avant.
// Si elles ne chargent pas, le jeu démarre avec la police du téléphone.
await Promise.all([
  document.fonts.load(`700 40px ${FONT}`),
  document.fonts.load(`italic 900 40px ${DISPLAY_FONT}`),
]).catch(() => []);

const parent = document.getElementById("game")!;
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent,
  backgroundColor: "#15144f",
  scale: {
    // `fillScreen` règle la taille : Phaser se tromperait quand le jeu est tourné en CSS.
    mode: Phaser.Scale.NONE,
    ...gameSize(parent.clientWidth, parent.clientHeight),
  },
  // Le temps réel de chaque image : le lissage de Phaser ajoute du retard aux mouvements.
  fps: { smoothStep: false },
  // Joystick, saut et tir en même temps, plus un doigt de marge.
  input: { activePointers: 4 },
  scene: [new LoaderScene("Menu"), MenuScene, JoinScene, LobbyScene, SkinsScene, SettingsScene, MapsScene, MatchScene],
});

fillScreen(game, parent);

// Accès depuis la console du navigateur, en développement seulement.
if (import.meta.env.DEV) Object.assign(window, { game });
