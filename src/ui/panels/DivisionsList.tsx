import { useState } from 'react';
import type { Division, GameState } from '../../engine/types';
import { fmt } from '../format';
import { DivisionRow } from './DivisionRow';

const FILTERS: { id: string; label: string; f: (d: Division) => boolean }[] = [
  { id: 'all', label: 'All', f: () => true },
  { id: 'rebel', label: 'Rebels', f: (d) => d.side === 'rebel' },
  { id: 'royal', label: 'Royal', f: (d) => d.command === 'king' },
  { id: 'state', label: 'Governors', f: (d) => d.command === 'state' },
  { id: 'garrison', label: 'Garrisons', f: (d) => d.command === 'garrison' },
  { id: 'moving', label: 'On the move', f: (d) => d.task.type !== 'home' },
];

export function DivisionsList({ game }: { game: GameState }) {
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState<'men' | 'xp'>('men');
  const f = FILTERS.find((x) => x.id === filter)!.f;
  const list = game.divisions.filter(f).sort((a, b) => (sort === 'men' ? b.soldiers - a.soldiers : b.xp - a.xp));
  const total = list.reduce((a, d) => a + d.soldiers, 0);
  return (
    <div className="scroll">
      <div className="filters">
        {FILTERS.map((x) => (
          <button key={x.id} className={`chip${filter === x.id ? ' on' : ''}`} onClick={() => setFilter(x.id)}>
            {x.label}
          </button>
        ))}
      </div>
      <div className="list">
        <div className="row between small muted" style={{ padding: '2px 0 6px' }}>
          <span>
            {list.length} divisions · {fmt(total)} soldiers
          </span>
          <button className="small" style={{ color: 'var(--accent)' }} onClick={() => setSort(sort === 'men' ? 'xp' : 'men')}>
            Sort: {sort === 'men' ? 'Size' : 'Experience'}
          </button>
        </div>
        {list.map((d) => (
          <DivisionRow key={d.id} game={game} d={d} showPlace />
        ))}
      </div>
    </div>
  );
}
