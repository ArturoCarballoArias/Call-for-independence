import { B } from '../../engine/balance';
import { divisionOutlook } from '../../engine/outlook';
import { strongholdOf } from '../../engine/util';
import type { GameState } from '../../engine/types';
import { useGame } from '../../store/game';
import { exposureStatus, fmt, ownerLabel, placeLabel, taskLabel, visibilityLines } from '../format';

const KIND: Record<string, string> = {
  royalGuard: 'Royal Guard',
  royalElite: "King's army",
  stateDivision: "Governor's division",
  garrison: 'Garrison',
  militia: 'Militia',
  rebelBand: 'Rebel band',
  rebelGarrison: 'Rebel garrison',
};

/** Everything about one division. Your own units show their full state; Crown units only what scouts can see. */
export function DivisionDetail({ game, id }: { game: GameState; id: number }) {
  const close = () => useGame.getState().showDetail(null);
  const d = game.divisions.find((x) => x.id === id);
  if (!d) return null;
  const mine = d.side === 'rebel';
  const o = divisionOutlook(game, d);
  const task = taskLabel(game, d);
  const status = d.kind === 'rebelBand' ? exposureStatus(game, d) : null;
  const Row = ({ k, v }: { k: string; v: string }) => (
    <div className="loss-line">
      {k} <b>{v}</b>
    </div>
  );
  return (
    <div className="backdrop" onClick={close}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="scroll">
          <div className="row between">
            <div className="grow">
              <h3 className="serif" style={{ fontSize: 22 }}>{d.name}</h3>
              <div className="small muted">
                {KIND[d.kind]} · {ownerLabel(game, d)}
              </div>
              <div className="small muted">
                {placeLabel(game, d)}
                {task ? ` · ${task}` : ''}
              </div>
            </div>
            <span className={`tier ${o.tier}`}>{o.tier}</span>
          </div>

          {d.fortified !== undefined && (
            <div className="small" style={{ marginTop: 8 }}>
              Holding out in the {strongholdOf(game.provinces[d.provinceId]).name}. It cannot be ambushed: the town is only taken by storming it. Each
              week about {Math.round(B.holdoutLoss * 100)}% of its men die or go over to the enemy in the streets, and a handful gives up.
            </div>
          )}
          <div className="stats3">
            <div>
              <div className="v">{fmt(d.soldiers)}</div>
              <div className="k">Fighting men</div>
            </div>
            <div>
              <div className="v">{mine ? fmt(d.wounded) : '?'}</div>
              <div className="k">Wounded</div>
            </div>
            <div>
              <div className="v">{mine ? Math.round(d.morale) : '?'}</div>
              <div className="k">Morale</div>
            </div>
          </div>

          <div className="section-title">Experience</div>
          <div className="meter">
            <i className="xp" style={{ width: `${o.tierProgress * 100}%` }} />
          </div>
          <div className="tiny muted" style={{ marginTop: 4 }}>
            {o.nextTier ? `${o.xpToNext} XP to ${o.nextTier}` : 'The best there is'} · fights at ×{o.quality.toFixed(2)} strength
            {mine ? ` · ${Math.round(d.xp)} XP` : ''}
          </div>

          {mine && (
            <>
              <div className="section-title">Next week</div>
              {d.wounded > 0 ? (
                <>
                  <Row k="Wounded returning to the ranks" v={`~${fmt(o.woundedRecover)}`} />
                  <Row k="Wounded who may die" v={`~${fmt(o.woundedDie)}`} />
                  <Row k="Still recovering after that" v={`~${fmt(d.wounded - o.woundedRecover - o.woundedDie)}`} />
                  {d.kind === 'rebelBand' &&
                    (d.id === game.rebellion.activeBandId ? (
                      <Row k="Resting now would return" v={`${fmt(o.restHeals)} at once`} />
                    ) : (
                      <Row k="Resting now would return" v={`${fmt(o.restHeals)} · give this band orders first`} />
                    ))}
                </>
              ) : (
                <div className="small muted">No wounded.</div>
              )}
              <Row k="Wages" v={`${fmt(o.wagesPerWeek)} coin / week`} />
              <Row k="Morale" v={`+${o.morale.gain} a week, up to ${o.morale.cap}`} />
              {status && (
                <>
                  <div className="section-title row between">
                    <span>Visibility</span>
                    <span className={status.cls}>{status.label}</span>
                  </div>
                  <div className="meter">
                    <i className={status.cls} style={{ width: `${d.exposure ?? 0}%` }} />
                  </div>
                  <div className="tiny muted" style={{ marginTop: 4 }}>
                    {status.hint}
                    {d.stance === 'hidden' ? ' Lying low this week.' : d.stance === 'ambush' ? ' Lying in wait this week.' : ''}
                    {visibilityLines(game, d).map((l) => (
                      <div key={l}>{l}</div>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
          {!mine && <div className="tiny muted" style={{ marginTop: 12 }}>Your scouts can count their men, but not their wounded or their spirit.</div>}
        </div>
        <div className="foot">
          <button className="btn block" onClick={close}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
