import type { LegendItem } from '@shared/ui/legend';

import { STANDING_FILL, standingKey } from './level-bar';
import { LEVELS } from '@core/models/level';

export { Legend } from '@shared/ui/legend';

/** The four level colours used by bars, blocks and badges. */
function levelItems(): LegendItem[] {
  return LEVELS.map((level) => ({
    label: standingKey(level),
    mark: '',
    tint: STANDING_FILL[level],
  }));
}

/** Centre and area pages: the level colours and the grey of children not yet assessed. */
export const LEVELS_LEGEND: readonly LegendItem[] = [
  ...levelItems(),
  { label: 'ready.notStarted', mark: '', tint: STANDING_FILL.notStarted },
];

/** A child's page: each competency block's colour, the empty block, the help mark and the
 * "first → now" line. */
export const CHILD_LEGEND: readonly LegendItem[] = [
  ...levelItems(),
  { label: 'ready.notAssessed', mark: '', dashed: true },
  { label: 'ready.legend.help', icon: 'warning', tone: 'warning' },
  { label: 'ready.legend.journey', pill: '→' },
];
