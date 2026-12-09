import { isWin, MIRROR, OUTCOME_LABEL } from '../../engine/battle';
import type { GameState, SideReport } from '../../engine/types';
import { useGame } from '../../store/game';
import { fmt } from '../format';

function SideBox({ s, label }: { s: SideReport; label: string }) {
  const resultLabel = { held: 'Held the field', withdrew: 'Withdrew', routed: 'Routed', destroyed: 'Destroyed' }[s.result];
  return (
    <div className="side-box">
      <div className="tiny muted">{label}</div>
      <div className="small ellipsis" style={{ fontWeight: 600, marginBottom: 6 }}>{s.name}</div>
      <div className="big">
        {fmt(s.start)} <span className="muted small">→</span> {fmt(s.end)}
      </div>
      <div className="loss-line">Killed <b>{fmt(s.killed)}</b></div>
      <div className="loss-line">Wounded <b>{fmt(s.wounded)}</b></div>
      <div className="loss-line">Captured <b>{fmt(s.captured)}</b></div>
      <div className="tiny muted" style={{ marginTop: 6 }}>{resultLabel}</div>
      {s.divisions.map((d) => (
        <div key={d.id} className="tiny" style={{ marginTop: 6 }}>
          <div className="ellipsis">{d.name}</div>
          <div className="muted">
            {fmt(d.before)} → {fmt(d.after)} · {d.tierBefore === d.tierAfter ? d.tierAfter : `${d.tierBefore} → ${d.tierAfter}`}
          </div>
          {d.xpAfter !== undefined && (
            <div className="xp-gain">
              +{Math.max(0, Math.round(d.xpAfter - d.xpBefore))} XP{d.tierBefore !== d.tierAfter ? ` · promoted to ${d.tierAfter}` : ''}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function BattleReport({ game, id }: { game: GameState; id: number }) {
  const close = useGame((s) => s.closeReport);
  const queue = useGame((s) => s.reportQueue);
  const r = game.battles.find((b) => b.id === id);
  if (!r) return null;
  const rebelAttacked = r.attackerSide === 'rebel';
  const outcome = rebelAttacked ? r.outcome : MIRROR[r.outcome];
  const mood = isWin(outcome) ? 'good' : outcome === 'stalemate' ? 'even' : 'bad';
  const rebels = rebelAttacked ? r.attacker : r.defender;
  const crown = rebelAttacked ? r.defender : r.attacker;
  const p = game.provinces[r.provinceId];
  return (
    <div className="backdrop" onClick={close}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="scroll">
          <div className="tiny muted" style={{ textAlign: 'center', textTransform: 'uppercase', letterSpacing: 1 }}>
            Week {r.turn} · {p.name}
            {r.ambush ? ' · Ambush' : ''}
            {r.siege ? ' · Siege' : ''}
          </div>
          <div className={`outcome serif ${mood}`}>{OUTCOME_LABEL[outcome]}</div>
          <div className="small muted" style={{ textAlign: 'center' }}>{r.title}</div>
          {r.risingBetrayed && (
            <div className="small" style={{ textAlign: 'center', marginTop: 6 }}>
              Someone talked: the garrison was waiting for you.
            </div>
          )}
          {r.ambushResult && (
            <div className="small" style={{ textAlign: 'center', marginTop: 6 }}>
              {!r.ambushResult.sprung
                ? 'The column spotted the ambush: it became an open battle.'
                : r.ambushResult.coin
                  ? `Carried off ${fmt(r.ambushResult.coin)} coin from the pay chest.`
                  : r.ambushResult.burned
                    ? `Burned ${fmt(r.ambushResult.burned)} coin of supplies. The column turns back.`
                    : r.ambushGoal === 'kill'
                      ? 'The ambushers struck to kill and vanished.'
                      : 'The ambushers struck and vanished, but found nothing worth taking.'}
            </div>
          )}
          <div className="vs">
            <SideBox s={rebels} label={rebelAttacked ? 'Rebels · attacking' : 'Rebels · defending'} />
            <SideBox s={crown} label={rebelAttacked ? 'Crown · defending' : 'Crown · attacking'} />
          </div>
          <details className="rounds">
            <summary>How the battle unfolded</summary>
            {r.rounds.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </details>
        </div>
        <div className="foot">
          <button className="btn primary block" onClick={close}>
            {queue.length > 1 ? `Next report (${queue.length - 1})` : 'Continue'}
          </button>
        </div>
      </div>
    </div>
  );
}
