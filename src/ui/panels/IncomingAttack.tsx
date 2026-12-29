import { useMemo, useState } from 'react';
import { forecastStand } from '../../engine/forecast';
import { clampRearguard, escapeChance, minRearguard, pendingForces, retreatOdds } from '../../engine/plans';
import type { GameState, PendingAttack } from '../../engine/types';
import { useGame } from '../../store/game';
import { fmt, pct } from '../format';
import { ForecastBox } from './Confirm';

/** A Crown army is attacking one of your bands: stand and fight, or slip away behind a rearguard. */
export function IncomingAttack({ game, pa }: { game: GameState; pa: PendingAttack }) {
  const answer = useGame((s) => s.answer);
  const f = pendingForces(game, pa);
  const [rear, setRear] = useState(() => (f ? Math.floor(f.band.soldiers * 0.2) : 0));
  const [stay, setStay] = useState(false);
  const stand = useMemo(() => forecastStand(game, pa), [game, pa]);
  if (!f) {
    return (
      <div className="backdrop">
        <div className="modal">
          <div className="scroll">
            <div className="outcome serif even">The threat has passed</div>
          </div>
          <div className="foot">
            <button className="btn primary block" onClick={() => answer(pa.id, { type: 'fight' })}>
              Continue
            </button>
          </div>
        </div>
      </div>
    );
  }
  const p = game.provinces[pa.provinceId];
  const b = f.band;
  const n = clampRearguard(b, rear);
  const minRear = minRearguard(b);
  const fail = retreatOdds(game, pa, n);
  const crownName = f.attackers.length === 1 ? f.attackers[0].name : `${f.attackers[0].name} and ${f.attackers.length - 1} more`;
  const place = pa.location === 'settlement' ? `inside ${p.settlement.name}` : `in the outskirts of ${p.name}`;
  const more = game.pendingAttacks.length - 1;
  const why =
    pa.reason === 'search'
      ? `They searched ${p.name} and found your camp.`
      : pa.reason === 'trail'
        ? `They followed your trail from ${game.provinces[pa.fromProvinceId ?? pa.provinceId].name}.`
        : pa.reason === 'exposed'
          ? 'Your band was exposed: they knew exactly where you were.'
          : pa.reason === 'retake'
            ? `They came to retake ${p.settlement.name}, with you inside.`
            : null;

  // Fresh from a victory: a chance to be gone before the army arrives. Otherwise the usual choice follows.
  if (pa.escape === 'open' && !stay) {
    const men = f.attackers.reduce((a, d) => a + d.soldiers, 0);
    return (
      <div className="backdrop">
        <div className="modal">
          <div className="scroll">
            <div className="tiny muted" style={{ textAlign: 'center', textTransform: 'uppercase', letterSpacing: 1 }}>
              Week {game.turn} · {p.name}
              {more > 0 ? ` · ${more} more attack${more > 1 ? 's' : ''} after this` : ''}
            </div>
            <div className="outcome serif even">Another army approaches</div>
            <div className="small muted" style={{ textAlign: 'center' }}>
              {crownName} ({fmt(men)} men) {f.attackers.length > 1 ? 'are' : 'is'} closing in on {b.name} ({fmt(b.soldiers)} men) {place}.
            </div>
            <div className="small" style={{ textAlign: 'center', marginTop: 10 }}>
              Fresh from your victory, you can try to be gone before they arrive. If it works, the whole band gets away to a neighbouring province. If not, you can still fight or retreat behind a rearguard.
            </div>
            {f.garrisons.length > 0 && <div className="tiny muted" style={{ textAlign: 'center', marginTop: 6 }}>Your garrison stays behind.</div>}
            <div className="loss-line" style={{ textAlign: 'center', marginTop: 10 }}>
              Chance to escape <b>{pct(escapeChance(game, pa))}</b>
            </div>
          </div>
          <div className="foot">
            <button className="btn grow" onClick={() => setStay(true)}>
              Stay
            </button>
            <button className="btn primary grow" onClick={() => answer(pa.id, { type: 'escape' })}>
              Try to escape
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="backdrop">
      <div className="modal">
        <div className="scroll">
          <div className="tiny muted" style={{ textAlign: 'center', textTransform: 'uppercase', letterSpacing: 1 }}>
            Week {game.turn} · {p.name}
            {more > 0 ? ` · ${more} more attack${more > 1 ? 's' : ''} after this` : ''}
          </div>
          <div className="outcome serif bad">You are attacked</div>
          <div className="small muted" style={{ textAlign: 'center' }}>
            {crownName} {pa.sally ? `sallied out of ${p.settlement.name} to attack` : f.attackers.length > 1 ? 'are attacking' : 'is attacking'} {b.name} {place}.
          </div>

          {pa.escape === 'failed' && <div className="small" style={{ textAlign: 'center', marginTop: 6 }}>You tried to get away, but they cut you off.</div>}
          {why && <div className="small" style={{ textAlign: 'center', marginTop: 6 }}>{why}</div>}

          <div className="section-title">If you stand and fight</div>
          {stand ? <ForecastBox f={stand} rebelsAttack={false} rebelName={f.garrisons.length ? `${b.name} and garrison` : b.name} crownName={crownName} /> : <div className="small muted">You have no fighting men.</div>}
          {pa.siege && <div className="tiny muted" style={{ marginTop: 6 }}>You defend from behind the walls of {p.settlement.name}.</div>}

          <div className="section-title">If you retreat</div>
          <div className="small muted">
            Leave men behind to hold them off while the rest slip away to a neighbouring province.
            {f.garrisons.length ? ' Your garrison fights in the rearguard too.' : ''} Survivors of the rearguard catch up later. At least {fmt(minRear)} must stay; seasoned men and Escape Routes make it likelier to work.
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <span className="small muted">Rearguard</span>
            <input type="range" min={minRear} max={Math.max(0, b.soldiers)} value={n} onChange={(e) => setRear(+e.target.value)} className="grow" />
            <b style={{ minWidth: 40, textAlign: 'right' }}>{fmt(n)}</b>
          </div>
          <div className="loss-line">
            Chance the retreat fails and you must fight anyway <b style={{ color: fail > 0.4 ? 'var(--bad)' : undefined }}>{pct(fail)}</b>
          </div>
        </div>
        <div className="foot">
          <button className="btn grow" onClick={() => answer(pa.id, { type: 'retreat', rearguard: n })}>
            Retreat
          </button>
          <button className="btn primary grow" onClick={() => answer(pa.id, { type: 'fight' })}>
            Fight
          </button>
        </div>
      </div>
    </div>
  );
}
