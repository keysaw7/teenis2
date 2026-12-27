import type * as Phaser from "phaser";
import { DEFAULT_MAP } from "@teenis2/shared";
import { queueImage, queueSound } from "./loader.ts";

/** Décors au choix. Le terrain a les mêmes dimensions partout : seul l'habillage change. */
export const MAPS = [
  { id: "stade", name: "Stade" },
  { id: "plage", name: "Plage" },
  { id: "toits", name: "Toits" },
  { id: "jungle", name: "Jungle" },
  { id: "banquise", name: "Banquise" },
  { id: "espace", name: "Espace" },
] as const;

/** Couleurs du sol et du court, du fond vers le bas de l'écran. */
interface Ground {
  soil: readonly [number, number, number];
  court: readonly [number, number];
  line: number;
  hasStripes?: boolean;
}
const GROUNDS: Record<(typeof MAPS)[number]["id"], Ground> = {
  stade: { soil: [0x13442a, 0x1b4a33, 0x113c2d], court: [0x307751, 0x318658], line: 0xe7fff1, hasStripes: true },
  plage: { soil: [0xaa6a48, 0x9f6444, 0x81503a], court: [0xb47855, 0xa86d51], line: 0xfff0d3 },
  toits: { soil: [0x363651, 0x333550, 0x20253f], court: [0x655a90, 0x5a5488], line: 0xf9dda9 },
  jungle: { soil: [0x1a4035, 0x22483b, 0x133c33], court: [0x6f6146, 0x625842], line: 0xfae9ba },
  banquise: { soil: [0x184160, 0x275165, 0x1e4155], court: [0x4f7e92, 0x456f88], line: 0xdaf0f6 },
  espace: { soil: [0x201b4e, 0x2e254d, 0x1f1a3e], court: [0x554a82, 0x4d4b75], line: 0xaff4ea },
};

export const groundOf = (map: string): Ground =>
  GROUNDS[MAPS.find(({ id }) => id === map)?.id ?? DEFAULT_MAP];

/** Panorama, filet, et objet posé autour du court. Le court lui-même est dessiné par `court.ts`. */
const LAYERS = ["fond", "filet", "objet"] as const;
export type Layer = (typeof LAYERS)[number];
const STORAGE_KEY = "teenis2.map";

const layerKey = (map: string, layer: Layer) => `map-${map}-${layer}`;
export const ambienceKey = (map: string) => `ambiance-${map}`;
export const previewKey = (map: string) => `map-${map}-apercu`;
const isKnown = (map: string) => MAPS.some(({ id }) => id === map);
/** Le stade est chargé au démarrage et sert de secours. */
const isExtra = (map: string) => map !== DEFAULT_MAP && isKnown(map);

let chosen: string | null = null;

/** Dernière map choisie sur ce téléphone. */
export function chosenMap(): string {
  if (chosen === null) {
    try {
      chosen = localStorage.getItem(STORAGE_KEY);
    } catch { /* Stockage privé indisponible. */ }
    chosen = MAPS.find(({ id }) => id === chosen)?.id ?? DEFAULT_MAP;
  }
  return chosen;
}

export function chooseMap(map: string): void {
  chosen = map;
  try {
    localStorage.setItem(STORAGE_KEY, map);
  } catch { /* Le choix reste disponible pour la session. */ }
}

/** Vrai si la map peut s'afficher. Une map inconnue s'affiche comme le stade. */
export const isMapReady = (scene: Phaser.Scene, map: string): boolean =>
  LAYERS.every((layer) => scene.textures.exists(layerKey(isExtra(map) ? map : DEFAULT_MAP, layer)));

/** Image d'un calque, ou celle du stade tant que la map n'est pas complète. */
export const mapTexture = (scene: Phaser.Scene, map: string, layer: Layer): string =>
  layerKey(isExtra(map) && isMapReady(scene, map) ? map : DEFAULT_MAP, layer);

/** Le minimum pour afficher un menu : le stade, sans son filet. */
export function queueMenuMap(scene: Phaser.Scene): void {
  for (const layer of ["fond", "objet"] as const) queueLayer(scene, DEFAULT_MAP, layer);
}

export function queueMap(scene: Phaser.Scene, map: string): void {
  for (const layer of LAYERS) queueLayer(scene, isExtra(map) ? map : DEFAULT_MAP, layer);
  if (isExtra(map)) queueSound(scene, ambienceKey(map), `audio/${ambienceKey(map)}.mp3`);
}

const queueLayer = (scene: Phaser.Scene, map: string, layer: Layer) =>
  queueImage(scene, layerKey(map, layer), `sprites/maps/${map}-${layer}.webp`);

/** Libère les maps qui ne servent plus, pour ménager la mémoire du téléphone. */
export function unloadMaps(scene: Phaser.Scene): void {
  for (const { id } of MAPS) {
    if (!isExtra(id)) continue;
    for (const layer of LAYERS) {
      const key = layerKey(id, layer);
      if (scene.textures.exists(key)) scene.textures.remove(key);
    }
    scene.cache.audio.remove(ambienceKey(id));
  }
}

export function queuePreviews(scene: Phaser.Scene): void {
  for (const { id } of MAPS) queueImage(scene, previewKey(id), `sprites/maps/${id}-apercu.webp`);
}

export const arePreviewsReady = (scene: Phaser.Scene): boolean =>
  MAPS.every(({ id }) => scene.textures.exists(previewKey(id)));
