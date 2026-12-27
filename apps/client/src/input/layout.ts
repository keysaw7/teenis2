/** Place et taille des commandes tactiles, réglables par le joueur et gardées sur le téléphone. */
export type ControlId = "stick" | "jump" | "kick";

/** Rayon à 100 %, et place d'origine : distances au bord de l'écran sur le côté, et en bas. */
export const CONTROLS = {
  stick: { radius: 132, home: { side: "left", dx: 205, dy: 185 } },
  jump: { radius: 92, home: { side: "right", dx: 430, dy: 145 } },
  kick: { radius: 122, home: { side: "right", dx: 185, dy: 195 } },
} as const;
export const IDS = ["kick", "jump", "stick"] as const satisfies readonly ControlId[];
export const SCALE = { min: 0.7, max: 1.4, step: 0.1 } as const;

/** Bords de l'écran où les commandes doivent rester entières. */
export interface Area {
  left: number;
  right: number;
  bottom: number;
}
/** Une commande à l'écran : son centre et sa taille. */
export interface Spot {
  x: number;
  y: number;
  scale: number;
}
export type Spots = Record<ControlId, Spot>;

/** Forme gardée : par rapport au bord le plus proche, pour convenir à tous les formats d'écran. */
interface Placement {
  side: "left" | "right";
  dx: number;
  dy: number;
  scale: number;
}
type Layout = Record<ControlId, Placement>;

const STORAGE_KEY = "teenis2.controls";
/** Espace gardé avec le bord de l'écran et entre deux commandes. */
const GAP = 8;
/** Limites du haut : le score et le menu, et la place du panneau de la page Réglages. */
const TOP = 330;
const PANEL = { left: -Infinity, right: Infinity, bottom: 860 } as const;

export const radiusOf = (id: ControlId, { scale }: Spot): number => CONTROLS[id].radius * scale;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const defaults = (): Layout => ({
  stick: { ...CONTROLS.stick.home, scale: 1 },
  jump: { ...CONTROLS.jump.home, scale: 1 },
  kick: { ...CONTROLS.kick.home, scale: 1 },
});

function load(): Layout {
  const layout = defaults();
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    for (const id of IDS) {
      const { side, dx, dy, scale } = saved?.[id] ?? {};
      if ((side === "left" || side === "right") && [dx, dy, scale].every(Number.isFinite)) {
        layout[id] = { side, dx, dy, scale: clamp(scale, SCALE.min, SCALE.max) };
      }
    }
  } catch { /* Stockage indisponible ou abîmé : places d'origine. */ }
  return layout;
}

/** Commandes choisies par le joueur, placées dans cet écran. */
export function loadSpots(area: Area): Spots {
  return arrange(load(), area);
}

export const defaultSpots = (area: Area): Spots => arrange(defaults(), area);

export function saveSpots(spots: Spots, { left, right, bottom }: Area): void {
  const placement = ({ x, y, scale }: Spot): Placement => {
    const side = x < (left + right) / 2 ? "left" : "right";
    return { side, dx: side === "left" ? x - left : right - x, dy: bottom - y, scale };
  };
  const layout: Layout = {
    stick: placement(spots.stick), jump: placement(spots.jump), kick: placement(spots.kick),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  } catch { /* Le réglage ne sera pas gardé. */ }
}

/** Déplace une commande au plus près de l'endroit voulu, sans sortir de l'écran ni couvrir les autres. */
export function moveSpot(spots: Spots, id: ControlId, x: number, y: number, area: Area): Spots {
  const spot = settle(spots, id, { ...spots[id], x, y }, area);
  return spot ? { ...spots, [id]: spot } : spots;
}

/** Change la taille d'une commande. Elle ou les autres s'écartent s'il le faut ; sans place, rien ne change. */
export function resizeSpot(spots: Spots, id: ControlId, scale: number, area: Area): Spots {
  const size = clamp(Math.round(scale * 10) / 10, SCALE.min, SCALE.max);
  const resized = keepInside(id, { ...spots[id], scale: size }, area);
  const others = IDS.filter((other) => other !== id);
  // Soit les autres s'écartent, soit elle : on garde ce qui dérange le moins le réglage.
  const results = [settleAll({ ...spots, [id]: resized }, others, area), settleAll({ ...spots, [id]: resized }, [id], area)]
    .filter((result) => result !== null);
  const moved = (result: Spots) =>
    IDS.reduce((sum, key) => sum + Math.hypot(result[key].x - spots[key].x, result[key].y - spots[key].y), 0);
  return results.sort((x, y) => moved(x) - moved(y))[0] ?? spots;
}

function settleAll(spots: Spots, ids: readonly ControlId[], area: Area): Spots | null {
  let next = spots;
  for (const id of ids) {
    const spot = settle(next, id, next[id], area);
    if (!spot) return null;
    next = { ...next, [id]: spot };
  }
  return next;
}

function arrange(layout: Layout, area: Area): Spots {
  const place = (id: ControlId) => {
    const { side, dx, dy, scale } = layout[id];
    return keepInside(id, { x: side === "left" ? area.left + dx : area.right - dx, y: area.bottom - dy, scale }, area);
  };
  let spots: Spots = { stick: place("stick"), jump: place("jump"), kick: place("kick") };
  // Un écran plus étroit que celui du réglage peut rapprocher deux commandes.
  for (const id of IDS) spots = { ...spots, [id]: settle(spots, id, spots[id], area) ?? spots[id] };
  return spots;
}

/** Place libre la plus proche de l'endroit voulu, au besoin contre une autre commande. null s'il n'y en a pas. */
function settle(spots: Spots, id: ControlId, wanted: Spot, area: Area): Spot | null {
  const others = IDS.filter((other) => other !== id);
  const room = (other: ControlId) => radiusOf(id, wanted) + radiusOf(other, spots[other]) + GAP;
  const isFree = (spot: Spot) =>
    others.every((other) => distance(spot, spots[other]) > room(other) - 0.5);
  const first = keepInside(id, wanted, area);
  if (isFree(first)) return first;
  const candidates = others.flatMap((other) => {
    const { x, y } = spots[other];
    const start = Math.atan2(first.y - y, first.x - x);
    return Array.from({ length: 72 }, (_, i) => {
      const angle = start + (i / 72) * Math.PI * 2;
      return keepInside(id, {
        ...wanted, x: x + Math.cos(angle) * room(other), y: y + Math.sin(angle) * room(other),
      }, area);
    });
  });
  return candidates.filter(isFree).sort((a, b) => distance(a, first) - distance(b, first))[0] ?? null;
}

const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

function keepInside(id: ControlId, spot: Spot, area: Area): Spot {
  const r = radiusOf(id, spot);
  const [left, right] = [area.left + r + GAP, area.right - r - GAP];
  const bottom = area.bottom - r - GAP;
  const x = clamp(spot.x, left, right);
  const y = clamp(spot.y, TOP + r, bottom);
  if (x + r <= PANEL.left || x - r >= PANEL.right || y - r >= PANEL.bottom) return { ...spot, x, y };
  // Sous le panneau : on sort du côté le plus proche.
  const exits = [
    { x, y: PANEL.bottom + r, cost: PANEL.bottom + r - y },
    { x: PANEL.left - r, y, cost: x - (PANEL.left - r) },
    { x: PANEL.right + r, y, cost: PANEL.right + r - x },
  ].filter((exit) => exit.x >= left && exit.x <= right && exit.y <= bottom);
  const exit = exits.sort((a, b) => a.cost - b.cost)[0];
  return exit ? { x: exit.x, y: exit.y, scale: spot.scale } : { ...spot, x, y: bottom };
}
