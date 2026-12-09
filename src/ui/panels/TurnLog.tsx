import type { GameState, LogEntry } from '../../engine/types';
import { useGame } from '../../store/game';

export function TurnLog({ game }: { game: GameState }) {
  const openReport = useGame((s) => s.openReport);
  const weeks = new Map<number, LogEntry[]>();
  for (const e of [...game.log].reverse()) {
    if (!weeks.has(e.turn)) weeks.set(e.turn, []);
    weeks.get(e.turn)!.push(e);
  }
  return (
    <div className="scroll">
      <div className="list">
        {[...weeks.entries()].map(([turn, entries]) => (
          <div key={turn}>
            <div className="log-week">Week {turn}</div>
            {entries.map((e, i) => (
              <div key={i} className={`log-entry ${e.kind}`} onClick={() => e.battleId && openReport(e.battleId)}>
                {e.text}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
