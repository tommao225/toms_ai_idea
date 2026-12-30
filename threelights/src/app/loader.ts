import type { GameData } from '../world/types.ts';
import anthropometry from '../../data/anthropometry.json';
import attributes from '../../data/attributes.json';
import training from '../../data/training.json';
import meet from '../../data/meet.json';
import injury from '../../data/injury.json';
import cuts from '../../data/cuts.json';
import events from '../../data/events.json';
import opponents from '../../data/opponents.json';

export function loadData(): GameData {
  return {
    anthropometry: anthropometry as unknown as GameData['anthropometry'],
    attributes: attributes as unknown as GameData['attributes'],
    training: training as unknown as GameData['training'],
    meet: meet as unknown as GameData['meet'],
    injury: injury as unknown as GameData['injury'],
    cuts: cuts as unknown as GameData['cuts'],
    events: events as unknown as GameData['events'],
    opponents: opponents as unknown as GameData['opponents'],
  };
}
