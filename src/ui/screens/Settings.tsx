import { useState } from 'react';
import { useGame } from '../../store/game';

export function Settings() {
  const { go, abandon, eraseAll, game } = useGame();
  const [confirm, setConfirm] = useState<null | 'abandon' | 'erase'>(null);
  return (
    <div className="screen">
      <div className="header">
        <button className="icon-btn" onClick={() => go('menu')} aria-label="Back">
          ‹
        </button>
        <h2 className="grow">Settings</h2>
      </div>
      <div className="scroll pad">
        <h3 className="serif" style={{ marginBottom: 8 }}>How to play</h3>
        <div className="prose">
          <p>
            You lead a rebellion against <b>King Aldric IV</b>. Each turn is a week. Tap the province where your band stands to act,
            or a neighbouring one to march there. You get <b>one action</b> a week.
          </p>
          <p>
            <b>Recruit</b> where people sympathise with you, <b>agitate</b> to win them over, <b>raid</b> for coin, and
            <b> ambush</b> marching columns. Take a settlement by defeating its garrison. Your men must be paid every week.
          </p>
          <p>
            Every action raises the Crown's <b>alert</b>. Governors will hunt you, then the King's elite. Hide, keep moving, and
            strike where they are weak. Take the capital to win.
          </p>
          <p>When your leader is captured the rebellion ends, and its legacy buys lasting upgrades for the next.</p>
        </div>
        <div style={{ display: 'grid', gap: 10, marginTop: 24 }}>
          {game?.status === 'playing' &&
            (confirm === 'abandon' ? (
              <button className="btn danger block" onClick={abandon}>
                Tap again to abandon (no legacy)
              </button>
            ) : (
              <button className="btn block" onClick={() => setConfirm('abandon')}>
                Abandon current rebellion
              </button>
            ))}
          {confirm === 'erase' ? (
            <button className="btn danger block" onClick={eraseAll}>
              Tap again to erase everything
            </button>
          ) : (
            <button className="btn danger block" onClick={() => setConfirm('erase')}>
              Erase all progress
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
