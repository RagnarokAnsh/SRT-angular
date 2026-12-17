import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { STANDINGS, type Standing } from './rules';

/** Bar fill for each standing (the dashboard's level colours). */
export const STANDING_FILL: Record<Standing, string> = {
  beginning: 'var(--level-beginning)',
  progressing: 'var(--level-progressing)',
  advancing: 'var(--level-advancing)',
  schoolReady: 'var(--level-schoolReady)',
  notStarted: 'var(--level-none)',
};

export function standingKey(standing: Standing): string {
  return standing === 'notStarted' ? 'ready.notStarted' : `levels.${standing}.label`;
}

/**
 * Children at each level as one bar, with the counts written out under it
 * ("Beginning 0 · Progressing 1 · …"). With `clickable`, each part is a button.
 */
@Component({
  selector: 'app-level-bar',
  imports: [TranslocoPipe],
  template: `
    <div class="bar" [class.is-empty]="!total()">
      @for (part of parts(); track part.standing) {
        @if (part.count) {
          @if (clickable()) {
            <button
              type="button"
              class="part"
              [class.is-selected]="selected() === part.standing"
              [style.flex-grow]="part.count"
              [style.background]="fill[part.standing]"
              [attr.aria-pressed]="selected() === part.standing"
              [attr.aria-label]="(key(part.standing) | transloco) + ': ' + part.count"
              (click)="picked.emit(part.standing)"
            >
              {{ part.count }}
            </button>
          } @else {
            <span
              class="part"
              [style.flex-grow]="part.count"
              [style.background]="fill[part.standing]"
              [attr.title]="(key(part.standing) | transloco) + ': ' + part.count"
              >{{ part.count }}</span
            >
          }
        }
      }
    </div>
    <ul class="legend">
      @for (part of parts(); track part.standing) {
        <li [class.is-selected]="selected() === part.standing">
          <span class="dot" [style.background]="fill[part.standing]" aria-hidden="true"></span>
          {{ key(part.standing) | transloco }} <strong>{{ part.count }}</strong>
        </li>
      }
    </ul>
  `,
  styles: `
    :host {
      display: block;
    }
    .bar {
      display: flex;
      gap: 2px;
      height: 36px;
      overflow: hidden;
      border-radius: var(--radius-sm);
      background: var(--color-surface-sunken);
    }
    .part {
      display: grid;
      flex: 1 1 0;
      place-items: center;
      min-width: 28px;
      border: 0;
      color: var(--level-text);
      font: inherit;
      font-size: var(--text-sm);
      font-weight: 800;
    }
    button.part {
      cursor: pointer;

      &:hover {
        filter: brightness(0.95);
      }
      &:focus-visible {
        outline: 3px solid var(--color-focus);
        outline-offset: -3px;
      }
    }
    .is-selected {
      box-shadow: inset 0 0 0 3px var(--color-text-strong);
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-4);
      margin: var(--space-2) 0 0;
      padding: 0;
      color: var(--color-text-muted);
      font-size: var(--text-sm);
      list-style: none;

      li {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
      }
      li.is-selected {
        box-shadow: none;
        color: var(--color-text-strong);
        font-weight: 700;
      }
      strong {
        color: var(--color-text-strong);
      }
    }
    .dot {
      width: 10px;
      height: 10px;
      border-radius: 3px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LevelBar {
  readonly counts = input.required<Record<Standing, number>>();
  /** Leave out "Not started" (e.g. when first checked, where it equals today's). */
  readonly withNotStarted = input(true);
  readonly clickable = input(false);
  readonly selected = input<Standing | null>(null);
  readonly picked = output<Standing>();

  protected readonly fill = STANDING_FILL;
  protected readonly key = standingKey;

  protected readonly parts = computed(() =>
    STANDINGS.filter((s) => this.withNotStarted() || s !== 'notStarted').map((standing) => ({
      standing,
      count: this.counts()[standing],
    })),
  );
  protected readonly total = computed(() => this.parts().reduce((n, p) => n + p.count, 0));
}
