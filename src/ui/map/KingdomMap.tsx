import { useMemo, useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import { getGeometry, MAP_H, MAP_W } from '../../engine/world/geometry';
import type { GameState } from '../../engine/types';
import { huntThreat } from '../../engine/intel';
import { activeBand, isExposed, rebelBands } from '../../engine/util';
import { short } from '../format';

interface Props {
  game: GameState;
  selected: number | null;
  onSelect: (id: number | null) => void;
  /** Highlight provinces reachable from the band. */
  showReach?: boolean;
  showBand?: boolean;
}

interface View {
  s: number;
  x: number;
  y: number;
}

const MIN = 1;
const MAX = 4;

function clampView(v: View): View {
  const s = Math.min(MAX, Math.max(MIN, v.s));
  const x = Math.min(0, Math.max(MAP_W - MAP_W * s, v.x));
  const y = Math.min(0, Math.max(MAP_H - MAP_H * s, v.y));
  return { s, x, y };
}

export function KingdomMap({ game, selected, onSelect, showReach = true, showBand = true }: Props) {
  const geo = getGeometry();
  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<View>({ s: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ moved: number; dist?: number }>({ moved: 0 });

  const b = activeBand(game);
  const bands = rebelBands(game);
  const reach = useMemo(() => (b && showReach ? new Set(geo.provinces[b.provinceId].neighbors) : new Set<number>()), [b, geo, showReach]);

  // Screen pixels → map units.
  const unit = () => {
    const r = svgRef.current!.getBoundingClientRect();
    const k = Math.min(r.width / MAP_W, r.height / MAP_H);
    return { k, r, ox: (r.width - MAP_W * k) / 2, oy: (r.height - MAP_H * k) / 2 };
  };

  const zoomAt = (cx: number, cy: number, factor: number) => {
    const { k, r, ox, oy } = unit();
    const mx = (cx - r.left - ox) / k;
    const my = (cy - r.top - oy) / k;
    setView((v) => {
      const s = Math.min(MAX, Math.max(MIN, v.s * factor));
      const f = s / v.s;
      return clampView({ s, x: mx - (mx - v.x) * f, y: my - (my - v.y) * f });
    });
  };

  const onDown = (e: PointerEvent) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) gesture.current = { moved: 0 };
    if (pointers.current.size === 2) {
      const [a, c] = [...pointers.current.values()];
      gesture.current.dist = Math.hypot(a.x - c.x, a.y - c.y);
    }
  };
  const onMove = (e: PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, cur);
    if (pointers.current.size === 1) {
      const { k } = unit();
      const dx = (cur.x - prev.x) / k;
      const dy = (cur.y - prev.y) / k;
      gesture.current.moved += Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y);
      setView((v) => clampView({ ...v, x: v.x + dx, y: v.y + dy }));
    } else if (pointers.current.size === 2) {
      const [a, c] = [...pointers.current.values()];
      const d = Math.hypot(a.x - c.x, a.y - c.y);
      gesture.current.moved += 20;
      if (gesture.current.dist) zoomAt((a.x + c.x) / 2, (a.y + c.y) / 2, d / gesture.current.dist);
      gesture.current.dist = d;
    }
  };
  const onUp = (e: PointerEvent) => {
    pointers.current.delete(e.pointerId);
  };
  const onWheel = (e: WheelEvent) => zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.15 : 1 / 1.15);
  const tap = (id: number | null) => {
    if (gesture.current.moved > 10) return;
    onSelect(id === selected ? null : id);
  };

  // Crown field armies, grouped by province.
  const armies = useMemo(() => {
    const m = new Map<number, { men: number; royal: boolean }>();
    for (const d of game.divisions) {
      if (d.side !== 'crown' || d.command === 'garrison' || d.soldiers <= 0) continue;
      const cur = m.get(d.provinceId) ?? { men: 0, royal: false };
      cur.men += d.soldiers;
      cur.royal ||= d.command === 'king';
      m.set(d.provinceId, cur);
    }
    return m;
  }, [game.divisions]);

  const labels = view.s >= 1.7;

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${MAP_W} ${MAP_H}`}
      preserveAspectRatio="xMidYMid meet"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onPointerLeave={onUp}
      onWheel={onWheel}
      onClick={(e) => e.target === svgRef.current && tap(null)}
    >
      <g transform={`translate(${view.x} ${view.y}) scale(${view.s})`}>
        {geo.provinces.map((pg, i) => {
          const p = game.provinces[i];
          const st = game.states[p.stateId];
          const fill = p.controller === 'rebel' ? 'var(--rebel)' : st.color;
          const cls = ['prov', selected === i ? 'sel' : '', selected !== i && reach.has(i) ? 'reach' : ''].join(' ');
          return (
            <path
              key={i}
              className={cls}
              d={`M${pg.polygon.map((pt) => pt.join(',')).join('L')}Z`}
              fill={fill}
              fillOpacity={p.controller === 'rebel' ? 0.75 : 0.55}
              onClick={() => tap(i)}
            />
          );
        })}
        {geo.provinces.map((pg, i) => {
          const s = game.provinces[i].settlement;
          const [x, y] = pg.center;
          const r = s.kind === 'capital' ? 11 : s.kind === 'city' ? 8 : s.kind === 'town' ? 6 : 4;
          return (
            <g key={`s${i}`} pointerEvents="none">
              {s.kind === 'capital' ? (
                <path d={`M${x - 12},${y + 7}L${x - 12},${y - 5}L${x - 6},${y + 1}L${x},${y - 9}L${x + 6},${y + 1}L${x + 12},${y - 5}L${x + 12},${y + 7}Z`} fill="var(--accent)" stroke="#1a1d22" strokeWidth={2} />
              ) : (
                <circle cx={x} cy={y} r={r} fill={s.kind === 'village' ? '#cfc9bb' : '#ece6d8'} stroke="#1a1d22" strokeWidth={2} />
              )}
              {(labels || s.kind === 'capital' || selected === i) && (
                <text className="map-label" x={x} y={y + r + 17}>
                  {s.name}
                </text>
              )}
            </g>
          );
        })}
        {[...armies.entries()].map(([pid, a]) => {
          const [x, y] = geo.provinces[pid].center;
          return (
            <g key={`a${pid}`} transform={`translate(${x + 18} ${y - 26})`} pointerEvents="none">
              <rect x={-4} y={-13} width={short(a.men).length * 9 + 22} height={22} rx={6} fill={a.royal ? '#3b3220' : '#2b2f35'} stroke={a.royal ? 'var(--accent)' : '#555'} />
              <path d="M2,-8 L12,-8 L12,-1 Q7,5 7,5 Q2,1 2,-1Z" fill={a.royal ? 'var(--accent)' : '#aaa'} />
              <text x={16} y={3} fontSize={14} fill="var(--text)" fontWeight={600}>
                {short(a.men)}
              </text>
            </g>
          );
        })}
        {showBand &&
          bands.map((bd, i) => {
            const [cx, cy] = geo.provinces[bd.provinceId].center;
            const sameBefore = bands.slice(0, i).filter((o) => o.provinceId === bd.provinceId).length;
            const leader = bd.id === game.rebellion.bandId;
            const active = bd.id === b?.id;
            const r = leader ? 17 : 13;
            return (
              <g key={`b${bd.id}`} transform={`translate(${cx - 26 - sameBefore * 30} ${cy - 8})`} pointerEvents="none">
                {isExposed(bd) && <circle r={r + 6} fill="none" stroke="var(--bad)" strokeWidth={3} opacity={0.9} />}
                {!isExposed(bd) && huntThreat(game, bd).searching.length > 0 && <circle r={r + 6} fill="none" stroke="var(--accent)" strokeWidth={3} strokeDasharray="4 3" opacity={0.95} />}
                <circle r={r} fill="var(--rebel)" stroke={active && bands.length > 1 ? 'var(--accent)' : '#f3e6dc'} strokeWidth={active && bands.length > 1 ? 4 : 2.5} strokeDasharray={bd.stance === 'hidden' ? '4 3' : undefined} />
                {bd.location === 'settlement' && <rect x={r - 6} y={-r - 2} width={9} height={9} fill="#ece6d8" stroke="#1a1d22" strokeWidth={1.5} />}
                {leader ? (
                  <path d="M-6,9 L-6,-10 L8,-5 L-6,0" fill="none" stroke="#f3e6dc" strokeWidth={2.5} strokeLinejoin="round" />
                ) : (
                  <text y={5} fontSize={14} fontWeight={700} fill="#f3e6dc" textAnchor="middle">
                    {i + 1}
                  </text>
                )}
              </g>
            );
          })}
      </g>
    </svg>
  );
}
