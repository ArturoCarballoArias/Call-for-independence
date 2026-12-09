import { useState } from 'react';
import { B } from '../../engine/balance';
import { provinceIncome } from '../../engine/economy';
import { forecastRecruit } from '../../engine/forecast';
import { blocked, isFreeMove, MAX_BANDS, type RebelAction } from '../../engine/rebellion';
import type { Division, GameState, Place } from '../../engine/types';
import { activeBand, divisionsAt, hasPerk, isAdjacent, isExposed, rebelBands, strongholdOf, the } from '../../engine/util';
import { useGame } from '../../store/game';
import { exposureStatus, fmt, pct, short, visibilityLines } from '../format';
import { DivisionRow } from '../panels/DivisionRow';

const KIND: Record<string, string> = { village: 'Village', town: 'Town', city: 'City', capital: 'Capital' };

export function ProvinceSheet({ game, id }: { game: GameState; id: number }) {
  const act = useGame((s) => s.act);
  const ask = useGame((s) => s.ask);
  const select = useGame((s) => s.select);
  const [detach, setDetach] = useState(0);
  const p = game.provinces[id];
  const st = game.states[p.stateId];
  const b = activeBand(game)!;
  const myBandsHere = rebelBands(game).filter((d) => d.provinceId === id && d.id !== b.id);
  const canSplit = hasPerk(game, 'hiddenNetwork') && rebelBands(game).length < MAX_BANDS;
  const here = b.provinceId === id;
  const inside = b.location === 'settlement';
  const adjacent = isAdjacent(b.provinceId, id);
  const exposed = isExposed(b);
  const status = exposureStatus(game, b);
  const income = provinceIncome(p);
  const sname = p.settlement.name;
  const sort = (ds: Division[]) => ds.sort((a, c) => (a.side === c.side ? c.soldiers - a.soldiers : a.side === 'rebel' ? -1 : 1));
  const at = (place: Place) => sort(divisionsAt(game, id, place));
  const crownAt = (place: Place) => divisionsAt(game, id, place, 'crown').filter((d) => d.soldiers > 0 && d.fortified === undefined);
  const keepMen = divisionsAt(game, id, 'settlement', 'crown').filter((d) => d.soldiers > 0 && d.fortified !== undefined).reduce((a, d) => a + d.soldiers, 0);
  const keep = strongholdOf(p).name;
  const marching = crownAt('outskirts').filter((d) => d.command !== 'garrison' && d.task.type !== 'home');
  const enemiesWithMe = here ? crownAt(b.location) : [];
  const garrisonHere = divisionsAt(game, id, b.location, 'rebel').find((d) => d.kind === 'rebelGarrison' || (d.kind === 'rebelBand' && d.id !== b.id && d.id !== game.rebellion.bandId));
  const menIn = (place: Place) => crownAt(place).reduce((a, d) => a + d.soldiers, 0);

  /** An action button. `confirm` opens the estimate dialog instead of acting at once. */
  const A = ({ a, title, sub, wide, hot, confirm }: { a: RebelAction; title: string; sub: string; wide?: boolean; hot?: boolean; confirm?: boolean }) => {
    const why = blocked(game, a);
    return (
      <button className={`action${wide ? ' wide' : ''}${hot ? ' hot' : ''}`} disabled={!!why} onClick={() => (confirm ? ask(a) : act(a))}>
        <b>{title}</b>
        <span>{why && why !== 'No actions left this week.' ? why : sub}</span>
      </button>
    );
  };

  const rf = forecastRecruit(game);
  const settlementMen = menIn('settlement');
  const outskirtsMen = menIn('outskirts');

  const Place = ({ place }: { place: Place }) => {
    const divs = at(place);
    const mine = here && b.location === place;
    return (
      <>
        <div className={`section-title row between${mine ? ' you-are-here' : ''}`}>
          <span>{place === 'settlement' ? `Inside ${sname}${p.settlement.walls ? ` · walls ${p.settlement.walls}` : ''}` : 'Outskirts'}</span>
          {mine && <span className="tiny">your band is here</span>}
        </div>
        {divs.length === 0 && <div className="small muted">Nobody under arms.</div>}
        {divs.map((d) => (
          <DivisionRow key={d.id} game={game} d={d} />
        ))}
      </>
    );
  };

  return (
    <div className="sheet">
      <div className="grip" />
      <div className="scroll">
        <div className="row between" style={{ marginTop: 6 }}>
          <div className="grow">
            <h3 className="serif">{p.name}</h3>
            <div className="small muted">
              {KIND[p.settlement.kind]} of {sname} · {p.terrain}
              {p.settlement.walls > 0 ? ` · walls ${p.settlement.walls}` : ''}
            </div>
            <div className="small muted">
              {st.name} · {st.governor}
            </div>
          </div>
          {p.controller === 'rebel' && <span className="chip-badge rebel">Rebel held</span>}
          <button className="icon-btn" onClick={() => select(null)} aria-label="Close">
            ×
          </button>
        </div>

        <div className="stats3">
          <div>
            <div className="v">{short(p.ruralPop + p.settlement.pop)}</div>
            <div className="k">People</div>
          </div>
          <div>
            <div className="v">{pct((p.ruralProsperity + p.settlement.prosperity) / 2)}</div>
            <div className="k">Prosperity</div>
          </div>
          <div>
            <div className="v" style={{ color: p.sympathy > 40 ? 'var(--good)' : undefined }}>{Math.round(p.sympathy)}%</div>
            <div className="k">Sympathy</div>
          </div>
        </div>
        <div className="tiny muted">
          {KIND[p.settlement.kind]} {fmt(p.settlement.pop)} · outskirts {fmt(p.ruralPop)} · {fmt(income.rural + income.urban)} coin/week
        </div>

        {myBandsHere.length > 0 && (
          <div className="band-chips">
            {myBandsHere.map((d) => (
              <button key={d.id} className="btn" style={{ minHeight: 40 }} onClick={() => act({ type: 'command', bandId: d.id })}>
                Command {d.name} ({fmt(d.soldiers)})
              </button>
            ))}
          </div>
        )}

        {here && (
          <>
            <div className="section-title row between">
              <span>
                {b.name} · {inside ? `inside ${sname}` : 'in the outskirts'}
              </span>
              <span className={status.cls}>{status.label}</span>
            </div>
            <div className="meter" title={`Exposure ${Math.round(b.exposure ?? 0)} / 100`}>
              <i className={status.cls} style={{ width: `${b.exposure ?? 0}%` }} />
              <b style={{ left: `${B.exposeThreshold}%` }} />
            </div>
            <div className="tiny muted" style={{ margin: '4px 0 10px' }}>
              {status.hint}
              {b.stance === 'hidden' ? ' Lying low this week.' : ''}
              {visibilityLines(game, b).map((l) => (
                <div key={l}>{l}</div>
              ))}
            </div>
            <div className="actions">
              <A a={{ type: 'recruit' }} title="Recruit" sub={rf.max > 0 ? `${rf.min}–${rf.max} may join · ${rf.costEach.toFixed(1)}c each` : 'No one willing'} confirm />
              <A a={{ type: 'agitate' }} title="Agitate" sub="Raise sympathy" />
              {inside ? (
                <A a={{ type: 'leaveSettlement' }} title={`Leave ${sname}`} sub="Back to the outskirts" />
              ) : (
                <A
                  a={{ type: 'enterSettlement' }}
                  title={p.controller === 'rebel' ? `Enter ${sname}` : `Sneak into ${sname}`}
                  sub={p.controller === 'rebel' ? 'Your own walls' : `${fmt(settlementMen)} on watch`}
                  confirm={p.controller === 'crown'}
                />
              )}
              {p.controller === 'crown' && !inside && <A a={{ type: 'raidCountryside' }} title="Raid outskirts" sub={outskirtsMen ? `${fmt(outskirtsMen)} soldiers about` : 'Coin, but locals suffer'} confirm />}
              {p.controller === 'crown' && <A a={{ type: 'raidSettlement' }} title={`Raid ${KIND[p.settlement.kind].toLowerCase()}`} sub={settlementMen ? `${fmt(settlementMen)} defenders` : 'Undefended'} confirm />}
              {p.controller === 'crown' && settlementMen === 0 && keepMen > 0 && (
                <A a={{ type: 'attack' }} title={`Storm the ${keep}`} sub={`${fmt(keepMen)} holding out · or wait them out`} confirm />
              )}
              {p.controller === 'crown' && !(settlementMen === 0 && keepMen > 0) && (
                <A
                  a={{ type: 'attack' }}
                  title={inside ? `Rise in ${sname}` : `Assault ${sname}`}
                  sub={settlementMen ? `${fmt(settlementMen)} defenders${!inside && p.settlement.walls ? ' behind walls' : ''}` : 'Undefended!'}
                  hot={settlementMen === 0}
                  confirm={settlementMen > 0}
                />
              )}
              {enemiesWithMe.map((d) => (
                <div key={d.id} className="wide-pair">
                  <A a={{ type: 'attack', targetId: d.id }} title="Battle" sub={`${d.name} · ${fmt(d.soldiers)} men · drive them off`} confirm />
                  {!exposed && <A a={{ type: 'ambush', targetId: d.id }} title="Ambush" sub="Strike and vanish" hot confirm />}
                </div>
              ))}
              <A a={{ type: 'hide' }} title="Lie low" sub="Exposure falls faster" />
              {!inside && <A a={{ type: 'lieInWait' }} title="Lie in wait" sub="Ambush who comes" />}
              <A a={{ type: 'rest' }} title="Rest" sub="Heal, restore morale" wide={inside} />
            </div>
            {b.soldiers > 1 && ((p.controller === 'rebel' && inside) || canSplit) && (
              <>
                <div className="section-title">Split off men (free)</div>
                <div className="row">
                  <input type="range" min={0} max={Math.max(0, b.soldiers - 1)} value={Math.min(detach, b.soldiers - 1)} onChange={(e) => setDetach(+e.target.value)} className="grow" />
                  <b style={{ minWidth: 40, textAlign: 'right' }}>{detach}</b>
                </div>
                <div className="actions" style={{ marginTop: 8 }}>
                  {p.controller === 'rebel' && inside && (
                    <button className="btn" disabled={!!blocked(game, { type: 'detach', count: detach })} onClick={() => (act({ type: 'detach', count: detach }), setDetach(0))}>
                      Leave as garrison
                    </button>
                  )}
                  {canSplit && (
                    <button className="btn" disabled={!!blocked(game, { type: 'split', count: detach })} onClick={() => (act({ type: 'split', count: detach }), setDetach(0))}>
                      Form new band
                    </button>
                  )}
                </div>
              </>
            )}
            {p.controller === 'rebel' && !inside && <div className="tiny muted" style={{ marginTop: 6 }}>Enter {sname} to leave a garrison there.</div>}
            {garrisonHere && (
              <button className="btn block" style={{ marginTop: 8 }} onClick={() => act({ type: 'absorb', divisionId: garrisonHere.id })}>
                Absorb {garrisonHere.name} into {the(b.name)}
              </button>
            )}
          </>
        )}

        {adjacent && (
          <>
            <div className="section-title">Neighbouring province</div>
            <div className="actions">
              <A a={{ type: 'move', to: id }} title="March here" sub={isFreeMove(game, { type: 'move', to: id }) ? 'Free: Forced March' : `Move ${the(b.name)}`} wide={!marching.length} />
              {marching.map((d) => (
                <A key={d.id} a={{ type: 'ambush', targetId: d.id }} title={`Ambush ${d.name}`} sub={`${fmt(d.soldiers)} men`} hot confirm />
              ))}
            </div>
          </>
        )}

        <Place place="outskirts" />
        <Place place="settlement" />
      </div>
    </div>
  );
}
