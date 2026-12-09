import { perkDef, PERKS, renownForLevel } from '../../engine/perks';
import { tierOf } from '../../engine/experience';
import type { GameState } from '../../engine/types';
import { rebelBands } from '../../engine/util';
import { useGame } from '../../store/game';
import { fmt } from '../format';

/** Shown on level-up: the player must pick one perk before acting again. */
export function PerkChoice({ game }: { game: GameState }) {
  const pick = useGame((s) => s.pickPerk);
  const choices = game.rebellion.perkChoices ?? [];
  return (
    <div className="backdrop">
      <div className="modal">
        <div className="scroll">
          <div className="tiny muted" style={{ textAlign: 'center', textTransform: 'uppercase', letterSpacing: 1 }}>
            Renown level {game.rebellion.level}
          </div>
          <div className="outcome serif even">Choose a perk</div>
          <div className="small muted" style={{ textAlign: 'center' }}>
            It lasts until this rebellion ends.
          </div>
          {choices.map((id) => {
            const p = perkDef(id)!;
            return (
              <button key={id} className="perk" onClick={() => pick(id)}>
                <b>{p.name}</b>
                <span>{p.desc}</span>
              </button>
            );
          })}
        </div>
        <div className="foot" />
      </div>
    </div>
  );
}

/** Overview of the rebellion: level, perks and bands. */
export function RebellionInfo({ game }: { game: GameState }) {
  const { setInfo, act } = useGame();
  const r = game.rebellion;
  const next = renownForLevel(r.level + 1);
  const bands = rebelBands(game);
  const held = game.provinces.filter((p) => p.controller === 'rebel').length;
  return (
    <div className="backdrop" onClick={() => setInfo(false)}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="scroll">
          <h3 className="serif" style={{ fontSize: 22 }}>{r.leader}'s rebellion</h3>
          <div className="small muted">
            Level {r.level} · renown {fmt(r.renown)} / {fmt(next)} · {held} province{held === 1 ? '' : 's'} held
          </div>

          <div className="section-title">Bands</div>
          {bands.map((b) => (
            <div key={b.id} className="div-row">
              <div className="grow">
                <div className="name">
                  {b.name}
                  {b.id === r.bandId ? ' ⚑' : ''}
                </div>
                <div className="tiny muted">
                  {game.provinces[b.provinceId].name} · {tierOf(b.xp)}
                </div>
              </div>
              <div className="men">{fmt(b.soldiers)}</div>
              {b.id === r.activeBandId ? (
                <span className="chip-badge rebel">Commanding</span>
              ) : (
                <button className="chip" onClick={() => act({ type: 'command', bandId: b.id })}>
                  Command
                </button>
              )}
            </div>
          ))}

          <div className="section-title">Perks ({r.perks.length})</div>
          {r.perks.length === 0 && <div className="small muted">Earn renown in battles, raids and conquest to reach level {r.level + 1} and choose a perk.</div>}
          {r.perks.map((id) => {
            const p = perkDef(id)!;
            return (
              <div key={id} className="perk owned">
                <b>{p.name}</b>
                <span>{p.desc}</span>
              </div>
            );
          })}
          {r.perks.length > 0 && r.perks.length < PERKS.length && (
            <div className="tiny muted" style={{ marginTop: 10 }}>{PERKS.length - r.perks.length} more perks can still be found.</div>
          )}
        </div>
        <div className="foot">
          <button className="btn block" onClick={() => setInfo(false)}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
