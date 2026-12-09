import { create } from 'zustand';
import { endTurn, migrate, newGame } from '../engine/game';
import { choosePerk } from '../engine/perks';
import { buyUpgrade, newMeta, settleRun } from '../engine/meta';
import { perform, resolveAttack, type AttackChoice, type RebelAction } from '../engine/rebellion';
import type { GameState, Meta } from '../engine/types';

/** structuredClone where available (Safari 15.4+), JSON copy otherwise. Game state is plain JSON data. */
const clone = <T,>(x: T): T => (typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x)));

const SAVE_KEY = 'cfi.save.v1';
const META_KEY = 'cfi.meta.v1';

export type Screen = 'menu' | 'newRun' | 'game' | 'legacy' | 'settings' | 'gameOver';
export type Tab = 'map' | 'divisions' | 'log';

function load<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function save(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or unavailable: play on without saving */
  }
}

interface Store {
  screen: Screen;
  tab: Tab;
  game: GameState | null;
  meta: Meta;
  selected: number | null;
  /** Battle reports waiting to be shown, oldest first. */
  reportQueue: number[];
  toast: string | null;
  lastLegacy: number;
  go: (s: Screen) => void;
  setTab: (t: Tab) => void;
  select: (id: number | null) => void;
  startRun: (provinceId: number) => void;
  act: (a: RebelAction) => void;
  /** An action waiting for the player to confirm it (with its estimate). */
  confirm: RebelAction | null;
  ask: (a: RebelAction) => void;
  cancelConfirm: () => void;
  /** Answer a Crown attack on a band. */
  answer: (attackId: number, choice: AttackChoice) => void;
  /** Division shown in the detail panel. */
  detail: number | null;
  showDetail: (id: number | null) => void;
  pickPerk: (id: string) => void;
  /** Show the rebellion overview (level, perks, bands). */
  infoOpen: boolean;
  setInfo: (open: boolean) => void;
  nextWeek: () => void;
  openReport: (id: number) => void;
  closeReport: () => void;
  buy: (id: string) => void;
  abandon: () => void;
  eraseAll: () => void;
  clearToast: () => void;
}

const savedGame = migrate(load<unknown>(SAVE_KEY));

export const useGame = create<Store>((set, get) => {
  const finishIfOver = (g: GameState) => {
    if (g.status === 'playing') return false;
    const meta = clone(get().meta);
    const pts = settleRun(meta, g);
    save(META_KEY, meta);
    save(SAVE_KEY, null);
    // Let the player read the battle that decided it before the curtain falls.
    set({ meta, lastLegacy: pts, screen: get().reportQueue.length ? 'game' : 'gameOver' });
    return true;
  };

  return {
    screen: 'menu',
    tab: 'map',
    game: savedGame,
    infoOpen: false,
    setInfo: (infoOpen) => set({ infoOpen }),
    meta: load<Meta>(META_KEY) ?? newMeta(),
    selected: null,
    confirm: null,
    detail: null,
    reportQueue: [],
    toast: null,
    lastLegacy: 0,

    go: (screen) => set({ screen, selected: null }),
    setTab: (tab) => set({ tab }),
    select: (selected) => set({ selected }),

    startRun: (provinceId) => {
      const g = newGame(provinceId, get().meta.upgrades, (Date.now() ^ (Math.random() * 1e9)) | 0);
      save(SAVE_KEY, g);
      set({ game: g, screen: 'game', tab: 'map', selected: provinceId, reportQueue: [], confirm: null, detail: null });
    },

    ask: (confirm) => set({ confirm }),
    cancelConfirm: () => set({ confirm: null }),
    showDetail: (detail) => set({ detail }),

    answer: (attackId, choice) => {
      const cur = get().game;
      if (!cur) return;
      const g = clone(cur);
      const res = resolveAttack(g, attackId, choice);
      if (!res.ok) {
        set({ toast: res.message });
        return;
      }
      save(SAVE_KEY, g);
      set({ game: g, toast: res.message, reportQueue: res.battleId ? [res.battleId] : [] });
      finishIfOver(g);
    },

    act: (a) => {
      const cur = get().game;
      if (!cur) return;
      const g = clone(cur);
      const res = perform(g, a);
      set({ confirm: null });
      if (!res.ok) {
        set({ toast: res.message });
        return;
      }
      save(SAVE_KEY, g);
      set({ game: g, toast: res.battleId ? null : res.message, reportQueue: res.battleId ? [res.battleId] : [] });
      finishIfOver(g);
    },

    pickPerk: (id) => {
      const cur = get().game;
      if (!cur) return;
      const g = clone(cur);
      if (choosePerk(g, id)) {
        save(SAVE_KEY, g);
        set({ game: g });
      }
    },

    nextWeek: () => {
      const cur = get().game;
      if (!cur) return;
      const g = clone(cur);
      const firstNew = g.nextBattleId;
      endTurn(g);
      const fresh = g.battles.filter((b) => b.id >= firstNew).map((b) => b.id);
      save(SAVE_KEY, g);
      set({ game: g, reportQueue: fresh, toast: fresh.length ? null : `Week ${g.turn} begins.` });
      finishIfOver(g);
    },

    openReport: (id) => set({ reportQueue: [id] }),
    closeReport: () =>
      set((s) => {
        const reportQueue = s.reportQueue.slice(1);
        const over = !reportQueue.length && s.game && s.game.status !== 'playing';
        return { reportQueue, ...(over ? { screen: 'gameOver' as const } : {}) };
      }),

    buy: (id) => {
      const meta = clone(get().meta);
      if (buyUpgrade(meta, id)) {
        save(META_KEY, meta);
        set({ meta });
      }
    },

    abandon: () => {
      save(SAVE_KEY, null);
      set({ game: null, screen: 'menu' });
    },

    eraseAll: () => {
      save(SAVE_KEY, null);
      save(META_KEY, null);
      set({ game: null, meta: newMeta(), screen: 'menu' });
    },

    clearToast: () => set({ toast: null }),
  };
});
