import { useGame } from '../../store/game';
import { fmt } from '../format';

export function GameOver() {
  const { game, lastLegacy, go } = useGame();
  if (!game) return null;
  const s = game.rebellion.stats;
  const won = game.status === 'victory';
  const stats: [string, string][] = [
    ['Weeks survived', fmt(s.turnsSurvived)],
    ['Battles won', `${s.battlesWon} / ${s.battlesFought}`],
    ['Enemies slain', fmt(s.enemiesKilled)],
    ['Provinces taken', fmt(s.provincesTaken)],
    ['Largest army', fmt(s.maxSoldiers)],
    ['Men recruited', fmt(s.recruited)],
  ];
  return (
    <div className="screen menu">
      <h1 className="title serif" style={{ color: won ? 'var(--accent)' : undefined }}>
        {won ? 'Independence!' : 'The rebellion falls'}
      </h1>
      <div className="subtitle" style={{ marginBottom: 0, maxWidth: 360 }}>{game.endReason}</div>
      <div className="over-stats">
        {stats.map(([k, v]) => (
          <div key={k}>
            <div className="v">{v}</div>
            <div className="k">{k}</div>
          </div>
        ))}
      </div>
      <div className="points" style={{ marginBottom: 18 }}>+{lastLegacy} legacy</div>
      {!won && <div className="small muted" style={{ marginBottom: 18, textAlign: 'center', maxWidth: 320 }}>Others will remember. The next to rise will be stronger.</div>}
      <button className="btn primary" onClick={() => go('legacy')}>
        Spend legacy
      </button>
      <button className="btn" onClick={() => go('newRun')}>
        Rise again
      </button>
    </div>
  );
}
