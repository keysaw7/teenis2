import { COURT, attackDir } from "@teenis2/shared";
import type { Side } from "@teenis2/shared";
import { WORLD_VIEW } from "./screen.ts";

/**
 * Caméra derrière le joueur, inclinée vers le filet. Tout l'affichage du terrain en découle.
 * `distance` : plus elle est grande, moins l'adversaire paraît petit.
 * `zoom` : le joueur le plus proche doit tenir dans la largeur quand il court au bord.
 */
const LENS = { distance: 4500, zoom: 1.117 } as const;
/** Jusqu'où un joueur peut reculer derrière sa ligne de fond. */
const REACH = COURT.halfLength + COURT.marginX;
/** Place gardée pour le score et l'adversaire en haut, pour les boutons en bas. */
const MARGIN = { top: 285, bottom: 330 } as const;

const scaleAt = (depth: number) => LENS.distance / (LENS.distance + depth);
/** Hauteur de la ligne d'horizon et étirement du court, selon l'écran. */
const sight = { vanishY: 0, drop: 1 };

/** Étire le court dans la hauteur libre : sur un écran plus haut, on voit le terrain de plus haut. */
export function fitCamera({ top, bottom }: { top: number; bottom: number }): void {
  const far = top + MARGIN.top;
  const near = bottom - MARGIN.bottom;
  sight.drop = (near - far) / (scaleAt(-REACH) - scaleAt(REACH));
  sight.vanishY = far - sight.drop * scaleAt(REACH);
}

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
    const scale = scaleAt(x * this.dir);
    return {
      x: WORLD_VIEW.width / 2 + z * this.dir * scale * LENS.zoom,
      y: sight.vanishY + sight.drop * scale - y * scale * LENS.zoom,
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
