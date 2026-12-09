import type { GameState } from '../../engine/types';
import { band } from '../../engine/util';
import { alertLabel, fmt } from '../format';

export function TopBar({ game, onMenu }: { game: GameState; onMenu: () => void }) {
  const b = band(game);
  const r = game.rebellion;
  const total = game.divisions.filter((d) => d.side === 'rebel').reduce((a, d) => a + d.soldiers, 0);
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
      <div className="stat" title={`Band ${b?.soldiers ?? 0}, all rebels ${total}`}>
        <span className="muted">Men</span>
        <b>{fmt(b?.soldiers ?? 0)}</b>
        {total > (b?.soldiers ?? 0) && <span className="muted">/{fmt(total)}</span>}
      </div>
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
