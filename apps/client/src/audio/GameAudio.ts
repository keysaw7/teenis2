import * as Phaser from "phaser";
import { queueSound } from "../view/loader.ts";
import { ambienceKey } from "../view/maps.ts";
import type { GameEvent, GameState, Side } from "@teenis2/shared";

const VARIANTS = { kick: 3, smash: 2, head: 3, lift: 2, bicycle: 2, bounce: 3, step: 4 } as const;
const CUES = ["net", "jump", "land", "point", "lost", "win", "lose", "click", "ooh", "cheer"] as const;
const LOOPS = { menu: 0.21, match: 0.115, stands: 0.12 };
/** Volume du fond sonore d'une map. Les plus graves s'entendent moins sur un téléphone : on les monte. */
const AMBIENCE = 0.12;
const AMBIENCES: Record<string, number> = { toits: 0.16, espace: 0.17 };
const PREFERENCE = "teenis2.sound";
type Group = keyof typeof VARIANTS;
const VOLUMES = { kick: 0.84, head: 0.84, smash: 0.95, bicycle: 0.95 } as const;
type Cue = (typeof CUES)[number];
type Mode = "menu" | "match" | "finished";
type Foot = { airborne: boolean; delay: number };

export class GameAudio {
  private static readonly games = new WeakMap<Phaser.Game, GameAudio>();
  private readonly last = new Map<Group, number>();
  private readonly feet: [Foot, Foot] = [{ airborne: false, delay: 0 }, { airborne: false, delay: 0 }];
  private enabled = true;
  private gesture = false;
  private hidden = document.hidden;
  private mode: Mode = "menu";
  private rally = 0;
  private map = "";

  static forScene(scene: Phaser.Scene): GameAudio {
    let audio = this.games.get(scene.game);
    if (!audio) {
      audio = new GameAudio(scene.game);
      this.games.set(scene.game, audio);
    }
    return audio;
  }

  private constructor(private readonly game: Phaser.Game) {
    try {
      this.enabled = localStorage.getItem(PREFERENCE) !== "off";
    } catch { /* Stockage privé indisponible. */ }

    // Phaser déverrouille le contexte audio. Le geste et le déverrouillage
    // peuvent arriver dans un ordre différent selon le navigateur.
    const listeners = new AbortController();
    const options = { signal: listeners.signal, capture: true };
    const activate = () => {
      this.gesture = true;
      this.startLoops();
    };
    for (const key of ["pointerup", "touchend", "keydown"]) {
      window.addEventListener(key, activate, { ...options, once: true });
    }
    const hide = () => {
      this.hidden = true;
      this.game.sound.removeAll();
    };
    const show = () => {
      this.hidden = document.hidden;
      this.startLoops();
    };
    document.addEventListener("visibilitychange", () => document.hidden ? hide() : show(), options);
    window.addEventListener("pagehide", hide, options);
    window.addEventListener("pageshow", show, options);
    game.events.on(Phaser.Core.Events.BLUR, hide);
    game.events.on(Phaser.Core.Events.FOCUS, show);
    game.sound.on(Phaser.Sound.Events.UNLOCKED, show);
    // Les musiques arrivent après le menu : elles démarrent dès qu'elles sont prêtes.
    game.cache.audio.events.on("add", () => this.startLoops());
    game.events.once(Phaser.Core.Events.DESTROY, () => listeners.abort());
  }

  queueEffects(scene: Phaser.Scene): void {
    const keys: string[] = [...CUES];
    for (const [group, count] of Object.entries(VARIANTS)) {
      for (let i = 1; i <= count; i++) keys.push(`${group}-${i}`);
    }
    for (const key of keys) queueSound(scene, key, `audio/${key}.mp3`);
  }

  queueLoop(scene: Phaser.Scene, loop: keyof typeof LOOPS): void {
    queueSound(scene, loop, `audio/${loop}.mp3`);
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  toggle(): void {
    this.enabled = !this.enabled;
    try {
      localStorage.setItem(PREFERENCE, this.enabled ? "on" : "off");
    } catch { /* Garde le choix pour la session. */ }
    if (this.enabled) {
      this.startLoops();
      this.click();
    } else {
      this.game.sound.removeAll();
    }
  }

  /** `map` : le fond sonore à jouer pendant le match, à la place des tribunes. */
  enter(mode: Mode, map = ""): void {
    this.mode = mode;
    this.map = map;
    this.rally = 0;
    for (const foot of this.feet) {
      foot.airborne = false;
      foot.delay = 0;
    }
    // Un retour au menu peut arriver au milieu d'un impact.
    for (const sound of this.game.sound.getAllPlaying()) {
      if (sound.key !== "click") this.game.sound.removeByKey(sound.key);
    }
    this.startLoops();
  }

  private get audible(): boolean {
    return this.enabled && this.gesture && !this.hidden && !document.hidden && !this.game.sound.locked;
  }

  private startLoops(): void {
    if (!this.audible || this.mode === "finished") return;
    const loop = (key: string, volume: number) => {
      if (this.game.cache.audio.exists(key) && !this.game.sound.isPlaying(key)) {
        this.game.sound.play(key, { loop: true, volume });
      }
    };
    loop(this.mode, LOOPS[this.mode]);
    if (this.mode !== "match") return;
    const ambience = ambienceKey(this.map);
    if (this.game.cache.audio.exists(ambience)) this.game.sound.removeByKey("stands");
    if (this.game.cache.audio.exists(ambience)) loop(ambience, AMBIENCES[this.map] ?? AMBIENCE);
    else loop("stands", LOOPS.stands);
  }

  click(): void {
    this.play("click", 0.42);
  }

  onMatchEvent(event: GameEvent, mySide: Side): void {
    switch (event.type) {
      case "kick":
        this.play(event.shot, VOLUMES[event.shot]);
        this.rally++;
        if (this.rally >= 6 && this.rally % 6 === 0) this.play("ooh", 0.32);
        break;
      case "lift":
        this.play("lift", 0.9);
        break;
      case "bounce": {
        const strength = Phaser.Math.Clamp((event.speed - 80) / 720, 0, 1);
        this.play("bounce", 0.36 + Math.sqrt(strength) * 0.58);
        break;
      }
      case "net":
        this.play("net", 0.74);
        break;
      case "point":
        this.rally = 0;
        this.play(event.side === mySide ? "point" : "lost", 0.32);
        this.play("cheer", 0.28);
        break;
      case "finished":
        this.enter("finished");
        this.play(event.winner === mySide ? "win" : "lose", 0.88);
        break;
    }
  }

  movement(state: GameState, mySide: Side, delta: number): void {
    for (const side of [0, 1] as const) {
      const player = state.players[side];
      const foot = this.feet[side];
      const airborne = player.y > 0;
      const speed = Math.hypot(player.vx, player.vz);
      if (state.phase === "rally" || state.phase === "serve") {
        if (airborne !== foot.airborne) {
          this.play(airborne ? "jump" : "land", airborne ? 0.26 : 0.38);
          foot.delay = 0.14;
        } else if (!airborne && speed > 85) {
          foot.delay -= delta;
          if (foot.delay <= 0) {
            this.play("step", side === mySide ? 0.135 : 0.095);
            foot.delay = Math.PI / (6 + speed * 0.019);
          }
        } else {
          foot.delay = 0;
        }
      }
      foot.airborne = airborne;
    }
  }

  private play(effect: Group | Cue, volume: number): void {
    if (!this.audible) return;
    let key: string = effect;
    if (effect in VARIANTS) {
      const group = effect as Group;
      const count = VARIANTS[group];
      const previous = this.last.get(group);
      const index = previous === undefined
        ? Math.floor(Math.random() * count)
        : (previous + 1 + Math.floor(Math.random() * (count - 1))) % count;
      this.last.set(group, index);
      key = `${group}-${index + 1}`;
    }
    if (this.game.cache.audio.exists(key)) {
      this.game.sound.play(key, { volume, rate: 0.96 + Math.random() * 0.08 });
    }
  }
}
