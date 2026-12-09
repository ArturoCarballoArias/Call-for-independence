import { describe, expect, it } from 'vitest';
import { playRun, type BotStyle } from './bot';
import { UPGRADES } from '../src/engine/meta';
import { legacyEarned } from '../src/engine/meta';

const summarize = (games: ReturnType<typeof playRun>[]) => {
  const turns = games.map((g) => g.rebellion.stats.turnsSurvived).sort((a, b) => a - b);
  return {
    wins: games.filter((g) => g.status === 'victory').length,
    medianTurns: turns[Math.floor(turns.length / 2)],
    maxTurns: turns[turns.length - 1],
    avgProvinces: games.reduce((a, g) => a + g.rebellion.stats.maxProvinces, 0) / games.length,
    avgBattles: games.reduce((a, g) => a + g.rebellion.stats.battlesFought, 0) / games.length,
    avgLegacy: games.reduce((a, g) => a + legacyEarned(g), 0) / games.length,
    peakArmy: games.reduce((a, g) => a + g.rebellion.stats.maxSoldiers, 0) / games.length,
  };
};

const maxed = Object.fromEntries(UPGRADES.map((u) => [u.id, u.max]));
const runs = (style: BotStyle, upgrades = {}, offset = 1) => Array.from({ length: 30 }, (_, i) => playRun(i + offset, upgrades, 300, style));

/**
 * The game is a roguelike: a first run should be short and hard whatever the play style, and legacy upgrades should
 * be what makes the rebellion a threat. Two bots: a cautious one and an aggressive raider that ambushes and retreats.
 */
describe('balance', () => {
  for (const style of ['cautious', 'raider'] as const) {
    it(`first run (${style}): very hard, but not instant death`, () => {
      const s = summarize(runs(style));
      console.log(`first run ${style}`, s);
      expect(s.wins).toBe(0);
      expect(s.medianTurns).toBeGreaterThan(8);
      expect(s.medianTurns).toBeLessThan(45);
    });
    it(`fully upgraded (${style}): clearly stronger than a first run`, () => {
      const first = summarize(runs(style));
      const s = summarize(runs(style, maxed, 100));
      console.log(`maxed ${style}`, s);
      expect(s.medianTurns).toBeGreaterThan(first.medianTurns * 1.8);
    });
  }
});
