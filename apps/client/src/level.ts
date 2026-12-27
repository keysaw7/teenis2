import { BOT_LEVELS } from "@teenis2/shared";
import type { BotLevel } from "@teenis2/shared";

const STORAGE_KEY = "teenis2.level";

export const LEVEL_NAMES: Record<BotLevel, string> = {
  easy: "Facile", medium: "Moyen", hard: "Difficile",
};

let chosen: BotLevel | null = null;

/** Dernier niveau du bot choisi sur ce téléphone. */
export function chosenLevel(): BotLevel {
  if (chosen === null) {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(STORAGE_KEY);
    } catch { /* Stockage privé indisponible. */ }
    chosen = BOT_LEVELS.find((level) => level === saved) ?? "medium";
  }
  return chosen;
}

export function chooseLevel(level: BotLevel): void {
  chosen = level;
  try {
    localStorage.setItem(STORAGE_KEY, level);
  } catch { /* Le choix reste disponible pour la session. */ }
}
