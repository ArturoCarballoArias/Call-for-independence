import { useEffect } from 'react';
import { useGame } from '../../store/game';
import { KingdomMap } from '../map/KingdomMap';
import { ProvinceSheet } from '../map/ProvinceSheet';
import { BattleReport } from '../panels/BattleReport';
import { DivisionsList } from '../panels/DivisionsList';
import { PerkChoice, RebellionInfo } from '../panels/Perks';
import { TopBar } from '../panels/TopBar';
import { TurnLog } from '../panels/TurnLog';

export function Game() {
  const { game, tab, setTab, selected, select, nextWeek, reportQueue, toast, clearToast, go, infoOpen } = useGame();
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(clearToast, 2600);
    return () => clearTimeout(t);
  }, [toast, clearToast]);
  if (!game) return null;
  const actionsLeft = game.rebellion.actionsLeft;

  return (
    <div className="screen">
      <TopBar game={game} onMenu={() => go('menu')} />
      {tab === 'map' && (
        <div className="map-wrap">
          <KingdomMap game={game} selected={selected} onSelect={select} />
          {selected !== null && <ProvinceSheet key={selected} game={game} id={selected} />}
          {selected === null && actionsLeft > 0 && game.turn === 1 && <div className="map-hint">Tap your banner's province to act</div>}
          {toast && selected === null && (
            <div className="toast" onClick={clearToast}>
              {toast}
            </div>
          )}
        </div>
      )}
      {tab === 'divisions' && <DivisionsList game={game} />}
      {tab === 'log' && <TurnLog game={game} />}
      {toast && tab === 'map' && selected !== null && (
        <div className="toast" style={{ position: 'fixed', top: 60, bottom: 'auto', zIndex: 10 }} onClick={clearToast}>
          {toast}
        </div>
      )}
      <div className="bottombar">
        <button className={`tab${tab === 'map' ? ' on' : ''}`} onClick={() => setTab('map')}>
          Map
        </button>
        <button className={`tab${tab === 'divisions' ? ' on' : ''}`} onClick={() => setTab('divisions')}>
          Divisions
        </button>
        <button className={`tab${tab === 'log' ? ' on' : ''}`} onClick={() => setTab('log')}>
          Log
        </button>
        <button className={`btn endturn${actionsLeft === 0 ? ' primary' : ''}`} disabled={!!game.rebellion.perkChoices} onClick={nextWeek}>
          End week
        </button>
      </div>
      {reportQueue.length > 0 && <BattleReport game={game} id={reportQueue[0]} />}
      {reportQueue.length === 0 && game.rebellion.perkChoices && game.status === 'playing' && <PerkChoice game={game} />}
      {infoOpen && !game.rebellion.perkChoices && <RebellionInfo game={game} />}
    </div>
  );
}
