import { UPGRADES, upgradeCost } from '../../engine/meta';
import { useGame } from '../../store/game';

export function Legacy() {
  const { meta, buy, go } = useGame();
  return (
    <div className="screen">
      <div className="header">
        <button className="icon-btn" onClick={() => go('menu')} aria-label="Back">
          ‹
        </button>
        <h2 className="grow">Legacy</h2>
        <span className="points">{meta.legacy} pts</span>
      </div>
      <div className="scroll">
        <div className="list">
          <p className="small muted" style={{ margin: '0 0 4px' }}>
            Every fallen rebellion leaves something behind. Upgrades are permanent.
          </p>
          {UPGRADES.map((u) => {
            const lvl = meta.upgrades[u.id] ?? 0;
            const maxed = lvl >= u.max;
            const cost = upgradeCost(u, lvl);
            return (
              <div key={u.id} className="upgrade">
                <div className="grow">
                  <div style={{ fontWeight: 600 }}>{u.name}</div>
                  <div className="small muted">{u.desc}</div>
                  <div className="pips">
                    {Array.from({ length: u.max }, (_, i) => (
                      <i key={i} className={i < lvl ? 'on' : ''} />
                    ))}
                  </div>
                </div>
                <button className="btn" style={{ minWidth: 76 }} disabled={maxed || meta.legacy < cost} onClick={() => buy(u.id)}>
                  {maxed ? 'Max' : cost}
                </button>
              </div>
            );
          })}
        </div>
      </div>
      <div className="bottombar">
        <button className="btn primary block" onClick={() => go('newRun')}>
          New Rebellion
        </button>
      </div>
    </div>
  );
}
