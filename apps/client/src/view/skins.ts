import type * as Phaser from "phaser";
import { DEFAULT_SKIN } from "@teenis2/shared";
import type { Side } from "@teenis2/shared";
import { queueAtlas, queueSheet } from "./loader.ts";

/** Une tenue existe dans les deux couleurs : le camp choisit laquelle s'affiche. `shown` : celle du vestiaire. */
export const SKINS = [
  { id: "classic", name: "Classique", accent: 0xffae42, shown: 1 },
  { id: "retro", name: "Rétro", accent: 0xffdca2, shown: 0 },
] as const;
export type Skin = (typeof SKINS)[number]["id"];

/** Dans le match : de dos en bas de l'écran, de face en haut. */
export type Facing = "dos" | "face";

/** Première image et nombre d'images de chaque pose. */
export const POSES = {
  idle: { start: 0, count: 4 },
  win: { start: 4, count: 4 },
  run: { start: 8, count: 4 },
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
/** Repères dans une case de 320 : milieu des pieds, et hauteur du perso debout. */
export const FIGURE = { cell: 320, footX: 160, footY: 290, height: 250 } as const;
/** Grandes images des menus : attente, victoire, déception. */
export const PORTRAIT = { width: 480, height: 564, footX: 240, footY: 540, figure: 500 } as const;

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

/** L'autre tenue : le bot, ou un ami pas encore arrivé, ne doit pas être notre jumeau. */
export const rivalSkin = (): Skin => SKINS.find(({ id }) => id !== equippedSkin())!.id;

const isKnown = (skin: string) => SKINS.some(({ id }) => id === skin);
const known = (skin: string): string => isKnown(skin) ? skin : DEFAULT_SKIN;
const sheetKey = (skin: string, side: Side, facing: Facing) => `skin-${known(skin)}-${TEAMS[side]}-${facing}`;
const portraitKey = (skin: string, side: Side) => `skin-${known(skin)}-${TEAMS[side]}-pose`;

export function queueSkin(scene: Phaser.Scene, skin: string, side: Side, facing: Facing): void {
  const id = known(skin);
  queueAtlas(scene, sheetKey(id, side, facing),
    `sprites/skins/${id}-${TEAMS[side]}-${facing}.webp`, `sprites/skins/${id}-${facing}.json`);
}

export const isSkinReady = (scene: Phaser.Scene, skin: string, side: Side, facing: Facing): boolean =>
  scene.textures.exists(sheetKey(skin, side, facing));

/** Planche de cette tenue, ou null tant qu'elle n'est pas chargée. */
export const skinTexture = (scene: Phaser.Scene, skin: string, side: Side, facing: Facing): string | null =>
  isSkinReady(scene, skin, side, facing) ? sheetKey(skin, side, facing) : null;

export const queuePortrait = (scene: Phaser.Scene, skin: string, side: Side): void =>
  queueSheet(scene, portraitKey(skin, side), `sprites/skins/${known(skin)}-${TEAMS[side]}-pose.webp`, PORTRAIT);

export const portraitTexture = (scene: Phaser.Scene, skin: string, side: Side): string | null => {
  const key = portraitKey(skin, side);
  return scene.textures.exists(key) ? key : null;
};

/** Au retour au menu, ne garde que les planches du prochain match contre le bot. */
export function unloadSkins(scene: Phaser.Scene): void {
  const kept = [sheetKey(equippedSkin(), 0, "dos"), sheetKey(rivalSkin(), 1, "face")];
  for (const { id } of SKINS) {
    for (const side of [0, 1] as const) {
      for (const facing of ["dos", "face"] as const) {
        const key = sheetKey(id, side, facing);
        if (!kept.includes(key) && scene.textures.exists(key)) scene.textures.remove(key);
      }
    }
  }
}
