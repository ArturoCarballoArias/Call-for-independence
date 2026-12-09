import { useMemo, useState } from 'react';
import { B } from '../../engine/balance';
import { forecastAction, forecastRecruit, type BattleForecast } from '../../engine/forecast';
import { sneakChance } from '../../engine/plans';
import { blocked, type RebelAction } from '../../engine/rebellion';
import type { AmbushGoal, GameState } from '../../engine/types';
import { activeBand } from '../../engine/util';
import { useGame } from '../../store/game';
import { fmt, odds, pct } from '../format';

/** Odds bar and the two sides, from the rebels' point of view. */
export function ForecastBox({ f, rebelsAttack, rebelName, crownName }: { f: BattleForecast; rebelsAttack: boolean; rebelName: string; crownName: string }) {
  const win = rebelsAttack ? f.win : f.loss;
  const loss = rebelsAttack ? f.loss : f.win;
  const r = rebelsAttack ? { men: f.attackerMen, tier: f.attackerTier, loss: f.attackerLoss } : { men: f.defenderMen, tier: f.defenderTier, loss: f.defenderLoss };
  const c = rebelsAttack ? { men: f.defenderMen, tier: f.defenderTier, loss: f.defenderLoss } : { men: f.attackerMen, tier: f.attackerTier, loss: f.attackerLoss };
  const verdict = win >= 0.7 ? 'Likely victory' : win >= 0.45 ? 'Good chance' : win >= 0.25 ? 'Risky' : 'Likely defeat';
  return (
    <>
      <div className="vs">
        <div className="side-box">
          <div className="tiny muted">Rebels</div>
          <div className="small ellipsis" style={{ fontWeight: 600 }}>{rebelName}</div>
          <div className="big">{fmt(r.men)}</div>
          <span className={`tier ${r.tier}`}>{r.tier}</span>
          <div className="loss-line">Likely losses <b>~{fmt(r.loss)}</b></div>
        </div>
        <div className="side-box">
          <div className="tiny muted">Crown</div>
          <div className="small ellipsis" style={{ fontWeight: 600 }}>{crownName}</div>
          <div className="big">{fmt(c.men)}</div>
          <span className={`tier ${c.tier}`}>{c.tier}</span>
          <div className="loss-line">Likely losses <b>~{fmt(c.loss)}</b></div>
        </div>
      </div>
      <div className="odds" aria-label="Estimated outcome">
        <i className="w" style={{ width: pct(win) }} />
        <i className="d" style={{ width: pct(1 - win - loss) }} />
        <i className="l" style={{ width: pct(loss) }} />
      </div>
      <div className="row between tiny muted">
        <span>Win {odds(win)}</span>
        <b style={{ color: 'var(--text)' }}>{verdict}</b>
        <span>Lose {odds(loss)}</span>
      </div>
    </>
  );
}

/** The bad case of a surprise attack, spelled out: red when it is likely to go wrong. */
function Risk({ open, chance, what, men, crownMen }: { open: BattleForecast; chance: number; what: 'spotted' | 'betrayed'; men: number; crownMen: number }) {
  const bad = open.loss >= 0.5;
  return (
    <div className="small" style={{ marginTop: 8, color: bad ? 'var(--bad)' : undefined }}>
      If {what} ({pct(chance)}): {what === 'spotted' ? 'an open battle' : 'a fight without surprise'} against {fmt(crownMen)} men.{' '}
      {bad ? 'You would likely be beaten' : open.win >= 0.5 ? 'You would likely still win' : 'It could go either way'}, and lose about {fmt(open.attackerLoss)} of your {fmt(men)} men.
    </div>
  );
}

const GOALS: { id: AmbushGoal; name: string; desc: string }[] = [
  { id: 'kill', name: 'Kill', desc: 'Most dead' },
  { id: 'plunder', name: 'Plunder', desc: 'Seize their pay' },
  { id: 'burn', name: 'Burn', desc: 'They turn back' },
];

const TITLES: Partial<Record<RebelAction['type'], string>> = {
  recruit: 'Recruit',
  raidCountryside: 'Raid the outskirts',
  raidSettlement: 'Raid the settlement',
  attack: 'Attack',
  ambush: 'Ambush',
  enterSettlement: 'Sneak in',
};

const EXPOSURE: Partial<Record<RebelAction['type'], string>> = {
  recruit: `+${B.exposeRecruit} exposure`,
  raidCountryside: `+${B.exposeRaidOutskirts} exposure, raises alert`,
  raidSettlement: `+${B.exposeRaidSettlement} exposure, raises alert`,
  attack: 'Your band will be exposed, raises alert',
  ambush: 'Your band will be exposed, raises alert',
  enterSettlement: `+${B.exposeSneak} exposure`,
};

/** Confirm an action after seeing what it will probably cost and bring. */
export function Confirm({ game, a }: { game: GameState; a: RebelAction }) {
  const { act, cancelConfirm } = useGame();
  const b = activeBand(game)!;
  const p = game.provinces[b.provinceId];
  const rf = forecastRecruit(game);
  const most = Math.max(1, Math.min(rf.max, rf.affordable));
  const [count, setCount] = useState(most);
  const [goal, setGoal] = useState<AmbushGoal>(a.type === 'ambush' ? (a.goal ?? 'kill') : 'kill');
  const final: RebelAction = a.type === 'recruit' ? { type: 'recruit', max: count } : a.type === 'ambush' ? { ...a, goal } : a;
  const fc = useMemo(() => (a.type === 'recruit' || a.type === 'enterSettlement' ? null : forecastAction(game, final)), [game, a, goal]); // eslint-disable-line react-hooks/exhaustive-deps
  const why = blocked(game, final);
  const target = a.type === 'ambush' || (a.type === 'attack' && a.targetId !== undefined) ? game.divisions.find((d) => d.id === a.targetId) : null;
  const title = target ? `${a.type === 'ambush' ? 'Ambush' : 'Battle with'} ${target.name}` : a.type === 'attack' && fc?.plan.opt.walls !== undefined ? fc.plan.opt.title! : a.type === 'attack' ? (b.location === 'settlement' ? `Rise in ${p.settlement.name}` : `Assault ${p.settlement.name}`) : TITLES[a.type] ?? 'Confirm';

  return (
    <div className="backdrop" onClick={cancelConfirm}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="scroll">
          <div className="tiny muted" style={{ textAlign: 'center', textTransform: 'uppercase', letterSpacing: 1 }}>
            {p.name} · estimate
          </div>
          <div className="outcome serif even">{title}</div>

          {a.type === 'recruit' && (
            <>
              <div className="small muted" style={{ textAlign: 'center', marginTop: 6 }}>
                Between <b>{rf.min}</b> and <b>{rf.max}</b> men may answer the call. You pay only for those who join.
              </div>
              <div className="section-title">Take at most</div>
              <div className="row">
                <input type="range" min={1} max={most} value={Math.min(count, most)} onChange={(e) => setCount(+e.target.value)} className="grow" />
                <b style={{ minWidth: 40, textAlign: 'right' }}>{count}</b>
              </div>
              <div className="loss-line">
                Expected men <b>{Math.min(count, rf.min)}–{Math.min(count, rf.max)}</b>
              </div>
              <div className="loss-line">
                Cost <b>{fmt(Math.min(count, rf.min) * rf.costEach)}–{fmt(Math.min(count, rf.max) * rf.costEach)} coin</b>
              </div>
              <div className="loss-line">
                Coin now <b>{fmt(game.rebellion.coin)}</b>
              </div>
              {rf.affordable < rf.max && <div className="tiny muted" style={{ marginTop: 6 }}>You can afford at most {rf.affordable} men.</div>}
            </>
          )}

          {a.type === 'enterSettlement' && (
            <>
              <div className="small muted" style={{ textAlign: 'center', marginTop: 6 }}>
                {fmt(b.soldiers)} men try to slip into {p.settlement.name} in small groups.
              </div>
              <div className="loss-line" style={{ marginTop: 12 }}>
                Chance the watch spots you <b>{pct(sneakChance(game, b))}</b>
              </div>
              <div className="tiny muted" style={{ marginTop: 6 }}>
                If spotted, your band is exposed inside the walls and the garrison may attack at the end of the week. Inside, you can raid the richer stores or rise up and
                strike the garrison by surprise, with no walls to help them.
              </div>
            </>
          )}

          {fc && a.type === 'ambush' && (
            <>
              <div className="small muted" style={{ textAlign: 'center', marginTop: 6 }}>
                Strike for {B.ambushRounds} rounds, then vanish before they can form up. Choose what the ambush is for:
              </div>
              <div className="goals">
                {GOALS.map((x) => (
                  <button key={x.id} className={`goal${goal === x.id ? ' on' : ''}`} onClick={() => setGoal(x.id)}>
                    <b>{x.name}</b>
                    <span>{x.desc}</span>
                  </button>
                ))}
              </div>
              {fc.overall && fc.open && (
                <>
                  <div className="section-title">Overall</div>
                  <ForecastBox f={fc.overall} rebelsAttack rebelName={b.name} crownName={fc.plan.defenders[0].name} />
                  <Risk open={fc.open} chance={fc.spotChance} what="spotted" men={b.soldiers} crownMen={fc.open.defenderMen} />
                </>
              )}
              <div className="section-title row between">
                <span>If sprung ({pct(1 - fc.spotChance)})</span>
              </div>
              <ForecastBox f={fc.battle} rebelsAttack rebelName={b.name} crownName={fc.plan.defenders[0].name} />
              {fc.reward && (fc.reward.coin > 0 || fc.reward.burned > 0) && (
                <div className="loss-line">
                  {fc.reward.coin > 0 ? 'Coin seized' : 'Supplies burned (their treasury)'} if sprung <b>~{fmt(fc.reward.coin || fc.reward.burned)}</b>
                </div>
              )}
              {goal === 'burn' && <div className="tiny muted">Burned out, the column loses heart and turns back home, abandoning its march.</div>}
              {goal === 'plunder' && fc.reward?.coin === 0 && <div className="tiny muted">Their paymaster's chest is empty.</div>}
              {fc.open && (
                <>
                  <div className="section-title">If spotted ({pct(fc.spotChance)}): open battle</div>
                  <ForecastBox f={fc.open} rebelsAttack rebelName={b.name} crownName={fc.plan.defenders[0].name} />
                </>
              )}
            </>
          )}
          {fc && a.type !== 'ambush' && fc.open && (
            <>
              {fc.overall && (
                <>
                  <div className="section-title">Overall</div>
                  <ForecastBox f={fc.overall} rebelsAttack rebelName={b.name} crownName={fc.plan.defenders.length === 1 ? fc.plan.defenders[0].name : `${fc.plan.defenders.length} units`} />
                  <Risk open={fc.open} chance={fc.spotChance} what="betrayed" men={b.soldiers} crownMen={fc.open.defenderMen} />
                </>
              )}
              <div className="section-title">If the plot holds ({pct(1 - fc.spotChance)})</div>
              <ForecastBox f={fc.battle} rebelsAttack rebelName={b.name} crownName={fc.plan.defenders.length === 1 ? fc.plan.defenders[0].name : `${fc.plan.defenders.length} units`} />
              <div className="section-title">If someone talks ({pct(fc.spotChance)}): the garrison is ready</div>
              <ForecastBox f={fc.open} rebelsAttack rebelName={b.name} crownName={fc.plan.defenders.length === 1 ? fc.plan.defenders[0].name : `${fc.plan.defenders.length} units`} />
              <div className="tiny muted" style={{ marginTop: 6 }}>
                Surprise wins the first blows, but the garrison knows its streets. Townsfolk help whoever they favour: agitate first, and loyal towns are likelier to betray you.
              </div>
            </>
          )}
          {fc && a.type !== 'ambush' && !fc.open && (
            <>
              <ForecastBox f={fc.battle} rebelsAttack rebelName={b.name} crownName={fc.plan.defenders.length === 1 ? fc.plan.defenders[0].name : `${fc.plan.defenders.length} units`} />
              {a.type === 'attack' && a.targetId !== undefined && <div className="tiny muted" style={{ marginTop: 6 }}>A full battle to beat them and drive them off. No surprise, no risk of being spotted.</div>}
              {fc.plan.opt.walls !== undefined && (
                <div className="tiny muted" style={{ marginTop: 6 }}>
                  They fight from behind stout doors and walls. Every week they hold out, some die and some come over to you: waiting is safer, if the Crown gives you time.
                </div>
              )}
              {fc.plan.opt.siege && fc.plan.opt.walls === undefined && <div className="tiny muted" style={{ marginTop: 6 }}>The defenders fight behind walls.</div>}
              {fc.plan.opt.maxRounds && <div className="tiny muted" style={{ marginTop: 6 }}>A raid is a short skirmish. If it is beaten off you take no loot.</div>}
            </>
          )}
          {!fc && (a.type === 'raidCountryside' || a.type === 'raidSettlement') && (
            <div className="small muted" style={{ textAlign: 'center', marginTop: 10 }}>No soldiers stand in your way.</div>
          )}
          {EXPOSURE[a.type] && <div className="tiny muted" style={{ marginTop: 10 }}>{EXPOSURE[a.type]}.</div>}
          {why && <div className="tiny" style={{ marginTop: 8, color: 'var(--bad)' }}>{why}</div>}
        </div>
        <div className="foot">
          <button className="btn grow" onClick={cancelConfirm}>
            Cancel
          </button>
          <button className="btn primary grow" disabled={!!why} onClick={() => act(final)}>
            {a.type === 'recruit' ? `Recruit up to ${count}` : 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}
