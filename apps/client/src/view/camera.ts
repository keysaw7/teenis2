import { attackDir } from "@teenis2/shared";
import type { Side } from "@teenis2/shared";
import { WORLD_VIEW } from "./screen.ts";

/**
 * Caméra derrière le joueur, inclinée vers le filet. Tout l'affichage du terrain en découle :
 * `docs/ASSETS.md` donne les coordonnées à l'écran des lignes et du filet.
 */
const LENS = { distance: 3245, zoom: 1.02, vanishY: -1488, drop: 2210 } as const;

export interface ScreenPoint {
  x: number;
  y: number;
  /** Taille apparente : plus grande près du bas de l'écran. */
  scale: number;
}

/** Montre le court depuis un camp : ce joueur est toujours en bas de son écran. */
export class CourtCamera {
  private readonly dir: 1 | -1;

  constructor(readonly side: Side) {
    this.dir = attackDir(side);
  }

  /** Place un point du monde 3D (x longueur, y hauteur, z largeur) sur l'écran. */
  project(x: number, y: number, z: number): ScreenPoint {
    const scale = LENS.distance / (LENS.distance + x * this.dir);
    return {
      x: WORLD_VIEW.width / 2 + z * this.dir * scale * LENS.zoom,
      y: LENS.vanishY + LENS.drop * scale - y * scale * LENS.zoom,
      scale: scale * LENS.zoom,
    };
  }

  /** Ordre d'affichage : ce qui est plus près du bas de l'écran passe devant. */
  depthOf(x: number): number {
    return 100 - (x * this.dir) / 10;
  }

  /** Vitesse latérale vue à l'écran, positive vers la droite. */
  lateral(z: number): number {
    return z * this.dir;
  }

  /** Direction à l'écran (droite, bas) vers les axes du monde. */
  toWorld(right: number, down: number): { x: number; z: number } {
    // `|| 0` évite un -0, que le serveur renverrait en 0.
    return { x: -down * this.dir || 0, z: right * this.dir || 0 };
  }
}
