import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * Placeholders shown while content loads, shaped like the content they stand for (announced
 * once to screen readers):
 * - `rows`: list rows with an avatar, two lines and actions (children, users, centres);
 * - `checklist`: the assessment's child rows (checkbox, two lines, four session slots);
 * - `competencies`: a domain heading and its competency cards;
 * - `tiles`: summary tiles (dashboard, admin overview);
 * - `form`: form fields;
 * - `block`: a picture or banner; `lines`: a paragraph.
 */
@Component({
  selector: 'app-skeleton',
  imports: [TranslocoPipe],
  template: `
    <span class="visually-hidden" role="status">{{ 'common.loading' | transloco }}</span>
    <div [class]="'items items--' + variant()" aria-hidden="true">
      @switch (variant()) {
        @case ('rows') {
          @for (i of items(); track i) {
            <div class="card row">
              <span class="bone bone--circle"></span>
              <span class="stack">
                <span class="bone bone--title" [style.width.%]="widths[i % 3]"></span>
                <span class="bone bone--text"></span>
              </span>
              <span class="bone bone--action"></span>
              <span class="bone bone--action"></span>
            </div>
          }
        }
        @case ('checklist') {
          @for (i of items(); track i) {
            <div class="card row">
              <span class="bone bone--check"></span>
              <span class="stack">
                <span class="bone bone--title" [style.width.%]="widths[i % 3]"></span>
                <span class="bone bone--text bone--short"></span>
              </span>
              <span class="slots">
                @for (s of [1, 2, 3, 4]; track s) {
                  <span class="bone bone--slot"></span>
                }
              </span>
            </div>
          }
        }
        @case ('competencies') {
          <span class="bone bone--heading"></span>
          <div class="grid">
            @for (i of items(); track i) {
              <div class="card competency">
                <span class="bone bone--media"></span>
                <span class="stack">
                  <span class="bone bone--title" [style.width.%]="widths[i % 3]"></span>
                  <span class="bone bone--text"></span>
                  <span class="bone bone--text bone--short"></span>
                </span>
              </div>
            }
          </div>
        }
        @case ('tiles') {
          @for (i of items(); track i) {
            <div class="card tile">
              <span class="bone bone--text bone--short"></span>
              <span class="bone bone--value"></span>
              <span class="bone bone--text"></span>
            </div>
          }
        }
        @case ('form') {
          @for (i of items(); track i) {
            <div class="field"><span class="bone bone--label"></span></div>
          }
        }
        @case ('block') {
          @for (i of items(); track i) {
            <span class="bone bone--block"></span>
          }
        }
        @default {
          @for (i of items(); track i) {
            <span class="bone bone--text"></span>
          }
        }
      }
    </div>
  `,
  styles: `
    @use 'mixins' as *;

    :host {
      display: block;
      margin-bottom: var(--space-4);
    }
    .items {
      display: grid;
      gap: var(--space-3);
    }
    .card {
      @include card;
    }

    // Bones: the shapes standing in for text, pictures and controls.
    .bone {
      display: block;
      flex: none;
      border-radius: var(--radius-sm);
      // A shade darker than --color-surface-sunken, so bones also show on the page background.
      background: linear-gradient(90deg, #ece5e2 0%, #f7f3f1 40%, #ece5e2 80%);
      background-size: 300% 100%;
      animation: shimmer 1.6s ease-in-out infinite;
    }
    .bone--text {
      width: 100%;
      height: 0.75rem;
    }
    .bone--short {
      width: 55%;
    }
    .bone--title {
      height: 1rem;
    }
    .bone--heading {
      width: min(60%, 280px);
      height: 1.375rem;
      margin-bottom: var(--space-1);
    }
    .bone--label {
      width: 35%;
      height: 0.75rem;
    }
    .bone--value {
      width: 40%;
      height: 1.75rem;
    }
    .bone--circle {
      width: 44px;
      height: 44px;
      border-radius: 50%;
    }
    .bone--action {
      width: 28px;
      height: 28px;
      margin-inline: 8px;
      border-radius: 50%;
    }
    .bone--check {
      width: 20px;
      height: 20px;
      margin-inline: 10px;
      border-radius: 4px;
    }
    .bone--slot {
      width: 26px;
      height: 26px;
      border-radius: 6px;
    }
    .bone--media {
      width: 64px;
      height: 64px;
      border-radius: var(--radius-md);
    }
    .bone--block {
      width: 100%;
      height: 220px;
      border-radius: var(--radius-lg);

      @include down(sm) {
        height: 180px;
      }
    }

    .stack {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: var(--space-2);
      min-width: 0;
    }

    // List rows, as in the child, user and centre lists.
    .row {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      min-height: 72px;
      padding: var(--space-2) var(--space-2) var(--space-2) var(--space-3);
    }
    .items--checklist .row {
      gap: var(--space-2);
      min-height: 64px;
      padding-left: var(--space-1);
    }
    .slots {
      display: flex;
      gap: 4px;
    }

    // Competency cards, in the same columns as the real grid.
    .items--competencies .grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-3);

      @include up(sm) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      @include up(lg) {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }
    .competency {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      min-height: 88px;
      padding: var(--space-3);
    }

    // Summary tiles: two per row on phones, then as many as fit.
    .items--tiles {
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    }
    .tile {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      min-height: 112px;
      padding: var(--space-3) var(--space-4);
    }

    // Form fields: an outlined box with its label.
    .items--form {
      gap: var(--space-5);
    }
    .field {
      display: flex;
      align-items: center;
      height: 56px;
      padding-inline: var(--space-4);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-sm);
      background: var(--color-surface);
    }

    .items--lines {
      gap: var(--space-3);

      .bone--text {
        height: 0.875rem;
      }

      .bone--text:last-child {
        width: 60%;
      }
    }

    @keyframes shimmer {
      from {
        background-position: 100% 50%;
      }
      to {
        background-position: 0 50%;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Skeleton {
  readonly variant = input<
    'rows' | 'checklist' | 'competencies' | 'tiles' | 'form' | 'block' | 'lines'
  >('rows');
  readonly count = input(3);
  protected readonly items = computed(() => Array.from({ length: this.count() }, (_, i) => i));
  /** Title lengths, varied so the rows don't look like stripes. */
  protected readonly widths = [55, 40, 65];
}
