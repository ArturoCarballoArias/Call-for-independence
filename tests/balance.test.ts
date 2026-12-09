import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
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

describe('balance', () => {
  it('first run: very hard, but not instant death', () => {
    const games = Array.from({ length: 30 }, (_, i) => playRun(i + 1));
    const s = summarize(games);
    console.log('first run', s, games.slice(0, 6).map((g) => g.endReason));
    expect(s.wins).toBe(0);
    expect(s.medianTurns).toBeGreaterThan(8);
  });
  it('fully upgraded: the rebellion becomes a real threat', () => {
    const maxed = Object.fromEntries(UPGRADES.map((u) => [u.id, u.max]));
    const games = Array.from({ length: 30 }, (_, i) => playRun(i + 100, maxed));
    const s = summarize(games);
    console.log('maxed', s);
    expect(s.avgProvinces).toBeGreaterThan(summarize(Array.from({ length: 10 }, (_, i) => playRun(i + 1))).avgProvinces);
  });
});
