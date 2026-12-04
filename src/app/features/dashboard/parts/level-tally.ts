import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoService } from '@jsverse/transloco';

import { LanguageService } from '@core/i18n/language';
import type { ChangeCounts, LevelCounts } from '@core/models/dashboard';
import { LEVELS } from '@core/models/level';

import { STANDING_TINT, standingLabelKey } from './standings';

/**
 * How many of a child's skills are at each level: the four levels in order, each a count on
 * its tint (zero faded), named in full on hover and to screen readers.
 */
@Component({
  selector: 'app-level-tally',
  template: `
    @for (level of levels; track level) {
      <span
        class="count"
        [class.is-zero]="!counts()[level]"
        [style.background]="tint[level]"
        aria-hidden="true"
        >{{ counts()[level] }}</span
      >
    }
    <span class="visually-hidden">{{ label() }}</span>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 2px;
    }
    .count {
      display: inline-grid;
      place-items: center;
      min-width: 22px;
      height: 20px;
      padding: 0 3px;
      border-radius: 6px;
      color: var(--level-text);
      font-size: 0.72rem;
      font-variant-numeric: tabular-nums;
      font-weight: 800;
    }
    .is-zero {
      opacity: 0.45;
    }
  `,
  host: { '[attr.title]': 'label()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LevelTally {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);

  readonly counts = input.required<LevelCounts>();
  /** Named first in the label ("A3: …"). */
  readonly session = input<number | null>(null);

  protected readonly levels = LEVELS;
  protected readonly tint = STANDING_TINT;

  protected readonly label = computed(() => {
    this.language.current();
    const counts = this.counts();
    const levels = LEVELS.map(
      (level) => `${this.transloco.translate(standingLabelKey(level))} ${counts[level]}`,
    ).join(', ');
    const session = this.session();
    return session === null
      ? levels
      : `${this.transloco.translate('dashboard.sessionShort', { n: session })}: ${levels}`;
  });
}

/** How many skills went up and how many went down (the rest stayed), with their arrows. */
@Component({
  selector: 'app-change-tally',
  imports: [MatIconModule],
  template: `
    <span class="way" data-change="up" [class.is-zero]="!changes().up" aria-hidden="true">
      <mat-icon svgIcon="arrow-up" />{{ changes().up }}
    </span>
    <span class="way" data-change="down" [class.is-zero]="!changes().down" aria-hidden="true">
      <mat-icon svgIcon="arrow-down" />{{ changes().down }}
    </span>
    <span class="visually-hidden">{{ label() }}</span>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      font-variant-numeric: tabular-nums;
      font-weight: 700;
    }
    .way {
      display: inline-flex;
      align-items: center;
      gap: 1px;

      mat-icon {
        width: 14px;
        height: 14px;
      }
      &[data-change='up'] {
        color: var(--color-success);
      }
      &[data-change='down'] {
        color: var(--color-danger);
      }
    }
    .is-zero {
      color: var(--color-text-muted) !important;
    }
  `,
  host: { '[attr.title]': 'label()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChangeTally {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);

  readonly changes = input.required<ChangeCounts>();

  protected readonly label = computed(() => {
    this.language.current();
    const changes = this.changes();
    const list = (['up', 'same', 'down'] as const)
      .map((way) => `${this.transloco.translate(`dashboard.change.short.${way}`)} ${changes[way]}`)
      .join(', ');
    return this.transloco.translate('dashboard.change.skills', { list });
  });
}
