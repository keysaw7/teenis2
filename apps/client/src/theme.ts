/** Couleurs et style communs, tirés des images de docs/references. */
export const COLORS = {
  ink: 0x0a0e1e,
  white: 0xffffff,
  /** Indexés par Side : orange puis bleu. */
  teams: [0xff7c0e, 0x1a86ff],
  /** Boutons : action principale, action courante, retour ou réglage. */
  primary: 0xff7c0e,
  secondary: 0x1a86ff,
  neutral: 0x2a3768,
} as const;

export const TEAM_NAMES = ["Orange", "Bleu"] as const;
export const TEAM_TEXT = ["#ff8a1e", "#2aa8ff"] as const;

export const FONT = "Fredoka";

/** Police du logo et des boutons. */
export const DISPLAY_FONT = "Kanit";

export const displayStyle = (size: number, color = "#ffffff") => ({
  fontFamily: `${DISPLAY_FONT}, system-ui, sans-serif`,
  fontStyle: "italic 900",
  fontSize: `${size}px`,
  color,
  // Les lettres inclinées dépassent de leur boîte.
  padding: { x: Math.round(size / 9), y: 0 },
});

export const textStyle = (size: number, color = "#ffffff") => ({
  fontFamily: `${FONT}, system-ui, sans-serif`,
  fontStyle: "700",
  fontSize: `${size}px`,
  color,
  stroke: "#0a0e1e",
  strokeThickness: Math.round(size / 4.5),
});
