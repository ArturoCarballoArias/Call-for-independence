import { renownForLevel } from '../../engine/perks';
import type { GameState } from '../../engine/types';
import { activeBand } from '../../engine/util';
import { useGame } from '../../store/game';
import { alertLabel, fmt } from '../format';

export function TopBar({ game, onMenu }: { game: GameState; onMenu: () => void }) {
  const setInfo = useGame((s) => s.setInfo);
  const b = activeBand(game);
  const r = game.rebellion;
  const total = game.divisions.filter((d) => d.side === 'rebel').reduce((a, d) => a + d.soldiers, 0);
  const lo = renownForLevel(r.level);
  const hi = renownForLevel(r.level + 1);
  const progress = Math.min(1, Math.max(0, (r.renown - lo) / (hi - lo)));
  return (
    <div className="topbar">
      <button className="icon-btn" style={{ width: 28, height: 28, marginLeft: -6 }} onClick={onMenu} aria-label="Menu">
        ≡
      </button>
      <div className="stat">
        <span className="muted">Wk</span>
        <b>{game.turn}</b>
      </div>
      <div className="stat">
        <span className="muted">Coin</span>
        <b>{fmt(r.coin)}</b>
      </div>
      <div className="stat" title={`${b?.name ?? 'Band'}: ${b?.soldiers ?? 0}, all rebels ${total}`}>
        <span className="muted">Men</span>
        <b>{fmt(b?.soldiers ?? 0)}</b>
        {total > (b?.soldiers ?? 0) && <span className="muted">/{fmt(total)}</span>}
      </div>
      <button className="level" onClick={() => setInfo(true)} aria-label="Rebellion overview">
        <span className="stat">
          <span className="muted">Lv</span>
          <b>{r.level}</b>
        </span>
        <span className="alert-bar level-bar">
          <i style={{ width: `${progress * 100}%` }} />
        </span>
      </button>
      <div className="grow" />
      <div title="Crown alert" style={{ textAlign: 'right' }}>
        <div className="tiny muted">{alertLabel(game.kingdom.alert)}</div>
        <div className="alert-bar">
          <i style={{ width: `${game.kingdom.alert}%`, background: game.kingdom.alert >= 60 ? 'var(--bad)' : undefined }} />
        </div>
      </div>
      <div className="dots" title="Actions left">
        {Array.from({ length: r.actionsPerTurn }, (_, i) => (
          <i key={i} className={i < r.actionsLeft ? 'on' : ''} />
        ))}
      </div>
    </div>
  );
}
