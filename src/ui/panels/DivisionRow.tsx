import { tierOf } from '../../engine/experience';
import type { Division, GameState } from '../../engine/types';
import { useGame } from '../../store/game';
import { exposureStatus, fmt, ownerLabel, sideColor, taskLabel } from '../format';

export function DivisionRow({ game, d, showPlace = false }: { game: GameState; d: Division; showPlace?: boolean }) {
  const tier = tierOf(d.xp);
  const task = taskLabel(game, d);
  const place = game.provinces[d.provinceId].name;
  const show = useGame((s) => s.showDetail);
  const status = d.kind === 'rebelBand' ? exposureStatus(game, d) : null;
  return (
    <div className="div-row tap" onClick={() => show(d.id)}>
      <div className="side-mark" style={{ background: sideColor(game, d) }} />
      <div className="grow">
        <div className="name ellipsis">{d.name}</div>
        <div className="tiny muted ellipsis">
          {ownerLabel(game, d)}
          {showPlace ? ` · ${place}` : ''}
          {task ? ` · ${task}` : ''}
          {status ? ' · ' : ''}
          {status && <span className={status.cls}>{status.label}</span>}
        </div>
        <div className="morale" title="Morale">
          <i style={{ width: `${d.morale}%` }} />
        </div>
      </div>
      <div>
        <div className="men">{fmt(d.soldiers)}</div>
        {d.wounded > 0 && <div className="tiny muted" style={{ textAlign: 'right' }}>+{fmt(d.wounded)} wnd</div>}
      </div>
      <span className={`tier ${tier}`}>{tier}</span>
    </div>
  );
}
