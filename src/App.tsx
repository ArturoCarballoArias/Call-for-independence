import { useGame } from './store/game';
import { Game } from './ui/screens/Game';
import { GameOver } from './ui/screens/GameOver';
import { Legacy } from './ui/screens/Legacy';
import { MainMenu } from './ui/screens/MainMenu';
import { NewRun } from './ui/screens/NewRun';
import { Settings } from './ui/screens/Settings';

export function App() {
  const screen = useGame((s) => s.screen);
  switch (screen) {
    case 'menu':
      return <MainMenu />;
    case 'newRun':
      return <NewRun />;
    case 'game':
      return <Game />;
    case 'gameOver':
      return <GameOver />;
    case 'legacy':
      return <Legacy />;
    case 'settings':
      return <Settings />;
  }
}
