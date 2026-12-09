import { useGame } from '../../store/game';

export function MainMenu() {
  const { game, meta, go } = useGame();
  const canContinue = game && game.status === 'playing';
  return (
    <div className="screen menu">
      <h1 className="title serif">Call for Independence</h1>
      <div className="subtitle">The Kingdom of Valdren</div>
      {canContinue && (
        <button className="btn primary" onClick={() => go('game')}>
          Continue · Week {game.turn}
        </button>
      )}
      <button className={`btn${canContinue ? '' : ' primary'}`} onClick={() => go('newRun')}>
        New Rebellion
      </button>
      <button className="btn" onClick={() => go('legacy')}>
        Legacy{meta.legacy > 0 ? ` · ${meta.legacy}` : ''}
      </button>
      <button className="btn" onClick={() => go('settings')}>
        Settings
      </button>
      {meta.runs > 0 && (
        <div className="foot">
          {meta.runs} rebellion{meta.runs > 1 ? 's' : ''} fallen{meta.victories ? ` · ${meta.victories} won` : ''} · longest {meta.bestTurns} weeks
        </div>
      )}
      <div className="version">v{__APP_VERSION__} · build {__APP_BUILD__}</div>
    </div>
  );
}
