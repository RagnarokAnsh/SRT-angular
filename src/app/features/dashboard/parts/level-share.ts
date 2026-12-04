import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoService } from '@jsverse/transloco';

import { LanguageService } from '@core/i18n/language';

import { percent } from '../model/levels';
import { STANDING_TINT, standingLabelKey } from './standings';

/** The levels whose share the area dashboards show. */
export type ShareLevel = 'beginning' | 'schoolReady';

/** A share (0–1) as the whole percent shown: "38%". */
export function formatShare(share: number): string {
  return `${percent(share, 1)}%`;
}

/**
 * The share of results at one level, as a whole percent on that level's tint, and, given
 * `from`, how many percentage points it moved since that session: green when it moved the good
 * way (fewer at Beginning, more at School Ready), red the other way.
 */
@Component({
  selector: 'app-level-share',
  imports: [MatIconModule],
  template: `
    <span class="share" [style.background]="tint()" [attr.title]="title()">
      {{ text() }}
      <span class="visually-hidden">({{ title() }})</span>
    </span>
    @if (delta(); as d) {
      <span class="delta" [attr.data-tone]="d.tone" [attr.title]="d.title">
        <mat-icon [svgIcon]="d.icon" aria-hidden="true" />
        {{ d.text }}
        <span class="visually-hidden">({{ d.title }})</span>
      </span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
    }
    .share {
      display: inline-grid;
      place-items: center;
      min-width: 2.8rem;
      padding: 2px 8px;
      border-radius: var(--radius-pill);
      color: var(--level-text);
      font-size: var(--text-sm);
      font-variant-numeric: tabular-nums;
      font-weight: 700;
    }
    .delta {
      display: inline-flex;
      align-items: center;
      gap: 1px;
      color: var(--color-text-muted);
      font-size: var(--text-sm);
      font-variant-numeric: tabular-nums;
      font-weight: 600;

      mat-icon {
        width: 16px;
        height: 16px;
      }
      &[data-tone='good'] {
        color: var(--color-success);
      }
      &[data-tone='bad'] {
        color: var(--color-danger);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LevelShare {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);

  readonly level = input.required<ShareLevel>();
  readonly value = input.required<number | null>();
  /** The earlier session's share, to show the change. */
  readonly from = input<number | null>(null);

  protected readonly tint = computed(() =>
    this.value() === null ? STANDING_TINT.none : STANDING_TINT[this.level()],
  );

  protected readonly text = computed(() => {
    const value = this.value();
    return value === null ? '–' : formatShare(value);
  });

  protected readonly title = computed(() => {
    this.language.current();
    const value = this.value();
    return value === null
      ? this.transloco.translate('dashboard.notAssessed')
      : this.transloco.translate('dashboard.share.at', {
          percent: formatShare(value),
          level: this.transloco.translate(standingLabelKey(this.level())),
        });
  });

  protected readonly delta = computed(() => {
    this.language.current();
    const value = this.value();
    const from = this.from();
    if (value === null || from === null) return null;
    const points = percent(value, 1) - percent(from, 1);
    const good = this.level() === 'beginning' ? points < 0 : points > 0;
    return {
      tone: points === 0 ? 'same' : good ? 'good' : 'bad',
      icon: points > 0 ? 'arrow-up' : points < 0 ? 'arrow-down' : 'arrow-right',
      text: String(Math.abs(points)),
      title: this.transloco.translate('dashboard.share.points', {
        n: `${points > 0 ? '+' : points < 0 ? '−' : '±'}${Math.abs(points)}`,
      }),
    };
  });
}
