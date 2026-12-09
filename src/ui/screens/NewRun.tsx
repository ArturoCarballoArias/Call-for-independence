import { useMemo, useState } from 'react';
import { createWorld } from '../../engine/world/generate';
import type { GameState } from '../../engine/types';
import { useGame } from '../../store/game';
import { KingdomMap } from '../map/KingdomMap';
import { fmt, short } from '../format';

/** Pick the province where the rebellion begins. */
export function NewRun() {
  const { go, startRun, game } = useGame();
  const [sel, setSel] = useState<number | null>(null);
  // A preview of the kingdom as it stands before the first spark.
  const preview = useMemo<GameState>(() => {
    const w = createWorld();
    return {
      version: 0, rngState: 0, turn: 0, status: 'playing', endReason: null, kingdom: w.kingdom, states: w.states, provinces: w.provinces,
      divisions: w.divisions, nextDivisionId: 0, nextBattleId: 0, battles: [], log: [], upgrades: {}, dead: 0,
      intel: { knownProvinceId: null, knownAge: 0 },
      rebellion: { leader: '', coin: 0, renown: 0, bandId: -1, actionsPerTurn: 1, actionsLeft: 1, stance: 'none', loudThisTurn: false, stats: { turnsSurvived: 0, battlesFought: 0, battlesWon: 0, enemiesKilled: 0, provincesTaken: 0, maxProvinces: 0, recruited: 0, maxSoldiers: 0 } },
    };
  }, []);
  const p = sel !== null ? preview.provinces[sel] : null;
  const garrison = p ? preview.divisions.filter((d) => d.provinceId === p.id).reduce((a, d) => a + d.soldiers, 0) : 0;
  const isCapital = p?.settlement.kind === 'capital';

  return (
    <div className="screen">
      <div className="header">
        <button className="icon-btn" onClick={() => go('menu')} aria-label="Back">
          ‹
        </button>
        <h2 className="grow">Raise the banner</h2>
      </div>
      <div className="map-wrap">
        <KingdomMap game={preview} selected={sel} onSelect={setSel} showReach={false} showBand={false} />
        {sel === null && <div className="map-hint">Tap a province to begin there</div>}
        {p && (
          <div className="sheet">
            <div className="grip" />
            <div className="scroll">
              <h3 className="serif" style={{ marginTop: 6 }}>{p.name}</h3>
              <div className="small muted">
                {p.settlement.name} · {preview.states[p.stateId].name} · {p.terrain}
              </div>
              <div className="stats3">
                <div>
                  <div className="v">{short(p.ruralPop + p.settlement.pop)}</div>
                  <div className="k">People</div>
                </div>
                <div>
                  <div className="v">{Math.round(p.sympathy)}%</div>
                  <div className="k">Sympathy</div>
                </div>
                <div>
                  <div className="v">{fmt(garrison)}</div>
                  <div className="k">Soldiers</div>
                </div>
              </div>
              {game?.status === 'playing' && <div className="small muted" style={{ marginBottom: 8 }}>This will abandon your current rebellion.</div>}
              <button className="btn primary block" disabled={isCapital} onClick={() => startRun(p.id)}>
                {isCapital ? 'Too close to the throne' : 'Raise the banner here'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
