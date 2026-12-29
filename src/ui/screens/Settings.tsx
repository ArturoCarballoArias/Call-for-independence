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
            Every province has <b>outskirts</b> and a <b>settlement</b>. Bands march into the outskirts. Going in or out of the
            settlement takes an action. You can walk into your own towns, and a hidden band can try to <b>sneak into</b> a Crown
            town to raid its stores or rise up against the garrison from inside, where its walls do not help it. Surprise wins the
            first blows, but the garrison knows its streets, the townsfolk help whoever they favour, and in a loyal town someone
            may betray the plot. A garrison beaten in its own streets falls back into its stronghold: storm it to take the town, or
            wait while hunger and desertion thin it out.
          </p>
          <p>
            <b>Recruit</b> where people sympathise with you, <b>agitate</b> to win them over, <b>raid</b> for coin, and
            <b> ambush</b> Crown units while you are hidden. Take a settlement by beating whoever is inside. Recruiting, raids and
            attacks show an estimate first, and you can cancel. Your men must be paid every week.
          </p>
          <p>
            You can fight a Crown unit two ways. A <b>battle</b> is a full fight to beat them and drive them off. An
            <b> ambush</b> (only while hidden) is a short strike from cover: kill as many as you can, seize their pay chest,
            or burn their supplies so they turn back home. A sprung ambush works even against much bigger armies, but if
            they spot you first it becomes an open battle against all of them.
          </p>
          <p>
            Each band has an <b>exposure</b> meter. Recruiting, agitating and above all raiding and fighting fill it. Once it is
            full your band is <b>exposed</b>. Separately, informers may <b>report</b> you to the Crown; a report only matters
            while you stay in that province, and fades after a few weeks. Once exposed the Crown knows where you are, nearby armies may attack, and a strong garrison may
            march out of its walls after you, leaving its town thinly held. When you are attacked you choose: <b>fight</b>, or
            <b> retreat</b> and leave a rearguard behind, with the chance that they catch you anyway. If another army comes soon after you <b>win a battle</b>, you first
            get a chance to escape with the whole band; if it fails you still choose to fight or retreat. To hide again, march to
            another province and <b>lie low</b>. Hidden is not safe from armies that search your province: then you are
            <b> hunted</b>. The Scouts perk and the Ears Everywhere upgrade warn you earlier and tell you your odds.
          </p>
          <p>
            Every action raises the Crown's <b>alert</b>, and the longer the rebellion lasts the higher the bounty on you: alert
            never falls below what the weeks have built up, informers talk more, and hunters follow your trail and close the
            roads around you. Governors will hunt you, then the King's elite. Seasoned men ambush better and are harder to
            spot, and slip away more often when they retreat. Tap any division to see
            its wounded, wages, experience and morale. Take the capital to win.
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
