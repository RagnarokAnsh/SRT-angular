import { LEVELS } from '@core/models/level';
import type { LegendItem } from '@shared/ui/legend';

import { STANDING_MARK, STANDING_TINT, standingLabelKey } from './standings';

export { Legend, type LegendItem } from '@shared/ui/legend';

/** The four levels as round marks, and (optionally) the empty ring of "not assessed". */
export function levelLegend(withNone = false): LegendItem[] {
  const items: LegendItem[] = LEVELS.map((level) => ({
    label: standingLabelKey(level),
    mark: STANDING_MARK[level],
    tint: STANDING_TINT[level],
  }));
  if (withNone) items.push({ label: 'dashboard.notAssessed', mark: '', dashed: true });
  return items;
}

/** The shares of results at Beginning and at School Ready, on their level's tint. */
export const SHARE_LEGEND: readonly LegendItem[] = [
  {
    label: 'dashboard.legendItems.beginningShare',
    pill: '40%',
    pillTint: STANDING_TINT.beginning,
    pillInk: 'var(--level-text)',
  },
  {
    label: 'dashboard.legendItems.readyShare',
    pill: '10%',
    pillTint: STANDING_TINT.schoolReady,
    pillInk: 'var(--level-text)',
  },
];

/** Better, same, lower: the arrows of every change. */
export const CHANGE_LEGEND: readonly LegendItem[] = [
  { label: 'dashboard.change.short.up', icon: 'arrow-up', tone: 'success' },
  { label: 'dashboard.change.short.same', icon: 'arrow-right', tone: 'muted' },
  { label: 'dashboard.change.short.down', icon: 'arrow-down', tone: 'danger' },
];
