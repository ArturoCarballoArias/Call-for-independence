import { useState } from 'react';
import { provinceIncome } from '../../engine/economy';
import { blocked, isFreeMove, MAX_BANDS, type RebelAction } from '../../engine/rebellion';
import { rebelRecruitable, rebelRecruitCost } from '../../engine/recruitment';
import type { GameState } from '../../engine/types';
import { activeBand, divisionsIn, hasPerk, isAdjacent, rebelBands, the } from '../../engine/util';
import { useGame } from '../../store/game';
import { fmt, pct, short } from '../format';
import { DivisionRow } from '../panels/DivisionRow';

const KIND: Record<string, string> = { village: 'Village', town: 'Town', city: 'City', capital: 'Capital' };

export function ProvinceSheet({ game, id }: { game: GameState; id: number }) {
  const act = useGame((s) => s.act);
  const select = useGame((s) => s.select);
  const [detach, setDetach] = useState(0);
  const p = game.provinces[id];
  const st = game.states[p.stateId];
  const b = activeBand(game)!;
  const myBandsHere = rebelBands(game).filter((d) => d.provinceId === id && d.id !== b.id);
  const scouts = hasPerk(game, 'scouts');
  const spotted = !!game.intel.sightings[b.id];
  const canSplit = hasPerk(game, 'hiddenNetwork') && rebelBands(game).length < MAX_BANDS;
  const canGarrison = p.controller === 'rebel';
  const here = b.provinceId === id;
  const adjacent = isAdjacent(b.provinceId, id);
  const divs = divisionsIn(game, id).sort((a, c) => (a.side === c.side ? c.soldiers - a.soldiers : a.side === 'rebel' ? -1 : 1));
  const income = provinceIncome(p);
  const marching = divisionsIn(game, id, 'crown').filter((d) => d.command !== 'garrison' && d.task.type !== 'home' && d.soldiers > 0);
  const garrisonHere = divs.find((d) => d.kind === 'rebelGarrison' || (d.kind === 'rebelBand' && d.id !== b.id && d.id !== game.rebellion.bandId));

  const A = ({ a, title, sub, wide, hot }: { a: RebelAction; title: string; sub: string; wide?: boolean; hot?: boolean }) => {
    const why = blocked(game, a);
    return (
      <button className={`action${wide ? ' wide' : ''}${hot ? ' hot' : ''}`} disabled={!!why} onClick={() => act(a)}>
        <b>{title}</b>
        <span>{why && why !== 'No actions left this week.' ? why : sub}</span>
      </button>
    );
  };

  const recruits = rebelRecruitable(game, p);
  const crownMen = divisionsIn(game, id, 'crown').reduce((a, d) => a + d.soldiers, 0);

  return (
    <div className="sheet">
      <div className="grip" />
      <div className="scroll">
        <div className="row between" style={{ marginTop: 6 }}>
          <div className="grow">
            <h3 className="serif">{p.name}</h3>
            <div className="small muted">
              {KIND[p.settlement.kind]} of {p.settlement.name} · {p.terrain}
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
              <span>{b.name} is here</span>
              {scouts && <span className={spotted ? 'spotted' : 'unseen'}>{spotted ? 'Spotted by the Crown' : 'Unseen'}</span>}
            </div>
            <div className="actions">
              <A a={{ type: 'recruit' }} title="Recruit" sub={recruits > 0 ? `~${recruits} willing · ${rebelRecruitCost(game).toFixed(1)}c each` : 'No one willing'} />
              <A a={{ type: 'agitate' }} title="Agitate" sub="Raise sympathy" />
              {p.controller === 'crown' && <A a={{ type: 'raidCountryside' }} title="Raid outskirts" sub="Coin, but locals suffer" />}
              {p.controller === 'crown' && <A a={{ type: 'raidSettlement' }} title={`Raid ${KIND[p.settlement.kind].toLowerCase()}`} sub="Surprise skirmish for loot" />}
              {(p.controller === 'crown' || crownMen > 0) && <A a={{ type: 'attack' }} title={p.controller === 'crown' ? `Take ${p.settlement.name}` : 'Attack'} sub={crownMen ? `${fmt(crownMen)} defenders` : 'Undefended!'} hot={crownMen === 0} />}
              {marching.map((d) => (
                <A key={d.id} a={{ type: 'ambush', targetId: d.id }} title={`Ambush ${d.name}`} sub={`${fmt(d.soldiers)} men`} wide hot />
              ))}
              <A a={{ type: 'hide' }} title="Hide" sub="Harder to find" />
              <A a={{ type: 'lieInWait' }} title="Lie in wait" sub="Ambush who comes" />
              <A a={{ type: 'rest' }} title="Rest" sub="Heal, restore morale" wide />
            </div>
            {(canGarrison || canSplit) && b.soldiers > 1 && (
              <>
                <div className="section-title">Split off men (free)</div>
                <div className="row">
                  <input type="range" min={0} max={Math.max(0, b.soldiers - 1)} value={Math.min(detach, b.soldiers - 1)} onChange={(e) => setDetach(+e.target.value)} className="grow" />
                  <b style={{ minWidth: 40, textAlign: 'right' }}>{detach}</b>
                </div>
                <div className="actions" style={{ marginTop: 8 }}>
                  {canGarrison && (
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
                <A key={d.id} a={{ type: 'ambush', targetId: d.id }} title={`Ambush ${d.name}`} sub={`${fmt(d.soldiers)} men`} hot />
              ))}
            </div>
          </>
        )}

        <div className="section-title">Forces ({divs.length})</div>
        {divs.length === 0 && <div className="small muted">No forces here.</div>}
        {divs.map((d) => (
          <DivisionRow key={d.id} game={game} d={d} />
        ))}
      </div>
    </div>
  );
}
