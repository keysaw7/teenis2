import type * as Phaser from "phaser";
import { DEFAULT_SKIN } from "@teenis2/shared";
import type { Side } from "@teenis2/shared";

/** Une tenue existe dans les deux couleurs : le camp choisit laquelle s'affiche. */
export const SKINS = [
  { id: "classic", name: "Classique", accent: 0xffae42 },
  { id: "eclipse", name: "Éclipse", accent: 0xa39aff },
  { id: "retro", name: "Rétro", accent: 0xffdca2 },
  { id: "volt", name: "Volt", accent: 0x66f5da },
] as const;
export type Skin = (typeof SKINS)[number]["id"];

/** De dos en bas de l'écran, de face en haut et dans les menus. */
export type Facing = "dos" | "face";

/** Première case et nombre d'images de chaque pose, dans des planches de 8 colonnes. */
export const POSES = {
  idle: { start: 0, count: 4 },
  win: { start: 4, count: 4 },
  run: { start: 8, count: 8 },
  kick: { start: 16, count: 4 },
  smash: { start: 20, count: 4 },
  head: { start: 24, count: 4 },
  lift: { start: 28, count: 4 },
  bicycle: { start: 32, count: 4 },
  jump: { start: 36, count: 1 },
  fall: { start: 37, count: 1 },
  sad: { start: 38, count: 2 },
} as const;
export type Pose = keyof typeof POSES;

const TEAMS = ["orange", "bleu"] as const;
const FRAME = { frameWidth: 320, frameHeight: 320 };
/** Milieu des pieds dans une case, et hauteur du perso debout. */
export const FIGURE = { originX: 160 / 320, originY: 290 / 320, height: 250 } as const;

const STORAGE_KEY = "teenis2.skin";
let equipped: Skin | null = null;

/** Tenue du joueur, la même dans les deux camps. */
export function equippedSkin(): Skin {
  if (equipped === null) {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(STORAGE_KEY);
    } catch { /* Stockage privé indisponible. */ }
    equipped = SKINS.find(({ id }) => id === saved)?.id ?? DEFAULT_SKIN;
  }
  return equipped;
}

export function equipSkin(skin: Skin): void {
  equipped = skin;
  try {
    localStorage.setItem(STORAGE_KEY, skin);
  } catch { /* Le choix reste disponible pour la session. */ }
}

const sheetName = (skin: string, side: Side, facing: Facing) => `${skin}-${TEAMS[side]}-${facing}`;
const sheetKey = (skin: string, side: Side, facing: Facing) => `skin-${sheetName(skin, side, facing)}`;

/** Met la planche en file de chargement si besoin. En dehors d'un `preload`, lancer `scene.load.start()`. */
export function loadSkin(scene: Phaser.Scene, skin: string, side: Side, facing: Facing): void {
  if (!SKINS.some(({ id }) => id === skin)) return;
  const key = sheetKey(skin, side, facing);
  // Phaser ignore une planche déjà en file.
  if (scene.textures.exists(key)) return;
  scene.load.spritesheet(key, `sprites/skins/${sheetName(skin, side, facing)}.webp`, FRAME);
}

/** Planche de cette tenue, ou celle de la tenue classique si elle est inconnue ou pas encore chargée. */
export function skinTexture(scene: Phaser.Scene, skin: string, side: Side, facing: Facing): string {
  const keys = [sheetKey(skin, side, facing), sheetKey(DEFAULT_SKIN, side, facing)];
  // Le bleu de face est chargé dès le menu : il remplace une planche qui n'arrive pas.
  return keys.find((key) => scene.textures.exists(key)) ?? sheetKey(DEFAULT_SKIN, 1, "face");
}

/** Au retour au menu, libère les tenues qu'on ne porte pas : chacune occupe beaucoup de mémoire. */
export function unloadSkins(scene: Phaser.Scene): void {
  for (const { id } of SKINS) {
    if (id === DEFAULT_SKIN || id === equippedSkin()) continue;
    for (const side of [0, 1] as const) {
      for (const facing of ["dos", "face"] as const) {
        const key = sheetKey(id, side, facing);
        if (scene.textures.exists(key)) scene.textures.remove(key);
      }
    }
  }
}

/** Pour le menu et un match contre le bot, qui joue en bleu avec la tenue classique. */
export function preloadSkins(scene: Phaser.Scene): void {
  loadSkin(scene, equippedSkin(), 0, "face");
  loadSkin(scene, equippedSkin(), 0, "dos");
  loadSkin(scene, DEFAULT_SKIN, 1, "face");
}

/** Pour un match en ligne : on ne connaît son camp et la tenue de l'adversaire qu'après la connexion. */
export function loadOnlineSkins(scene: Phaser.Scene): void {
  for (const side of [0, 1] as const) {
    loadSkin(scene, equippedSkin(), side, "dos");
    loadSkin(scene, DEFAULT_SKIN, side, "face");
  }
  scene.load.start();
}

export const areOnlineSkinsReady = (scene: Phaser.Scene): boolean => ([0, 1] as const).every((side) =>
  scene.textures.exists(sheetKey(equippedSkin(), side, "dos")) &&
  scene.textures.exists(sheetKey(DEFAULT_SKIN, side, "face")));

const PREVIEWS = "skin-apercus";

export function preloadSkinPreviews(scene: Phaser.Scene): void {
  if (!scene.textures.exists(PREVIEWS)) {
    scene.load.spritesheet(PREVIEWS, "sprites/skins/apercus.webp", FRAME);
  }
}

/** Une tenue par colonne, dans l'ordre de `SKINS` ; une ligne par couleur. */
export const addSkinPreview = (scene: Phaser.Scene, index: number, side: Side): Phaser.GameObjects.Image =>
  scene.add.image(0, 0, PREVIEWS, side * SKINS.length + index).setOrigin(FIGURE.originX, FIGURE.originY);
