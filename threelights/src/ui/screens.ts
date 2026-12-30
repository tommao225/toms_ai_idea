import type { GameData, GameState } from '../world/types.ts';
import type { Session } from '../app/session.ts';
import { titleScreen, createScreen, hubScreen, cycleScreen, preScreen, resultScreen } from './screens-outside.ts';
import { meetScreen } from './screens-meet.ts';

export interface AppView {
  data: GameData;
  state: GameState;
  session: Session;
  hasSave: boolean;
}

export interface ScreenParts {
  top: string;
  bottom: string;
}

export function renderScreen(v: AppView): ScreenParts {
  switch (v.state.phase) {
    case 'title': return titleScreen(v);
    case 'create': return createScreen(v);
    case 'hub': return hubScreen(v);
    case 'cycle': return cycleScreen(v);
    case 'pre': return preScreen(v);
    case 'meet': return meetScreen(v);
    case 'result': return resultScreen(v);
    default: return titleScreen(v);
  }
}
