import * as Phaser from "phaser";

/** Empreinte de chaque fichier de `public/`, écrite au build : une nouvelle version a une nouvelle adresse. */
declare const __FILES__: Record<string, string>;

export const asset = (path: string): string => {
  const hash = __FILES__[path];
  return hash ? `${path}?v=${hash}` : path;
};

const KEY = "Loader";
/** Lots à charger quand plus rien d'urgent n'est en cours. */
let background: (() => void)[] = [];

/** Chargeur commun, toujours actif : il continue pendant qu'on passe d'un écran à l'autre. */
export class LoaderScene extends Phaser.Scene {
  constructor(private readonly first: string) {
    super(KEY);
  }

  create(): void {
    this.scene.launch(this.first);
  }

  override update(): void {
    if (this.load.isLoading()) return;
    const next = background.shift();
    if (!next) return;
    next();
    this.load.start();
  }
}

const loaderOf = (scene: Phaser.Scene) => scene.scene.get(KEY).load;

/** Charge ces lots un par un, en laissant passer devant ce qu'un écran attend. Remplace les précédents. */
export function loadInBackground(batches: (() => void)[]): void {
  background = batches;
}

/** Met une image en file, sauf si elle est déjà là. `startLoading` lance la file. */
export function queueImage(scene: Phaser.Scene, key: string, path: string): void {
  if (!scene.textures.exists(key)) loaderOf(scene).image(key, asset(path));
}

export function queueSheet(scene: Phaser.Scene, key: string, path: string, size: { width: number; height: number }): void {
  if (scene.textures.exists(key)) return;
  loaderOf(scene).spritesheet(key, asset(path), { frameWidth: size.width, frameHeight: size.height });
}

export function queueAtlas(scene: Phaser.Scene, key: string, image: string, plan: string): void {
  if (!scene.textures.exists(key)) loaderOf(scene).atlas(key, asset(image), asset(plan));
}

export function queueSound(scene: Phaser.Scene, key: string, path: string): void {
  if (!scene.cache.audio.exists(key)) loaderOf(scene).audio(key, asset(path));
}

export function startLoading(scene: Phaser.Scene): void {
  // Sans effet si un chargement est en cours : il prendra les nouveaux fichiers à la suite.
  loaderOf(scene).start();
}

/** Vrai quand tout est prêt, ou quand plus rien ne charge : un fichier manquant ne bloque pas le jeu. */
export const isSettled = (scene: Phaser.Scene, isReady: () => boolean): boolean =>
  isReady() || !loaderOf(scene).isLoading();

/** Lance la file, puis appelle `onDone` dès que tout est prêt : tout de suite si c'est déjà le cas. */
export function whenLoaded(scene: Phaser.Scene, isReady: () => boolean, onDone: () => void): void {
  startLoading(scene);
  if (isSettled(scene, isReady)) {
    onDone();
    return;
  }
  const stop = () => scene.events.off(Phaser.Scenes.Events.UPDATE, check);
  const check = () => {
    if (!isSettled(scene, isReady)) return;
    stop();
    onDone();
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, check);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, stop);
}

export const onProgress = (scene: Phaser.Scene, show: (value: number) => void): void => {
  loaderOf(scene).on(Phaser.Loader.Events.PROGRESS, show);
};
