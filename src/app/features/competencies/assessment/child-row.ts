import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoPipe } from '@jsverse/transloco';

import { lastMeasurements } from '@core/assessment/progress';
import { SESSION_NUMBERS } from '@core/models/assessment';
import { AgePipe } from '@shared/pipes/age-pipe';
import { AppDatePipe } from '@shared/pipes/app-date-pipe';

import type { ChildProgress } from './assessment-model';

/**
 * One child on the assessment board: a tick box with the name (in the colour of the latest
 * level) and age, then a tile per assessment (level and date; the next one dashed). The
 * details (age at the time, height, weight, remarks) open under the tiles, lined up with them
 * on wide screens. The board's header names the columns (see `--board-columns`).
 */
@Component({
  selector: 'app-assessment-child-row',
  imports: [
    MatButtonModule,
    MatCheckboxModule,
    MatIconModule,
    MatTooltipModule,
    TranslocoPipe,
    AgePipe,
    AppDatePipe,
  ],
  template: `
    @let p = progress();
    @let latest = latestLevel();
    <mat-checkbox
      class="who"
      [checked]="selected()"
      [disabled]="p.nextSession === null || disabled()"
      (change)="selectedChange.emit($event.checked)"
    >
      <span
        class="name"
        [style.color]="latest ? 'var(--level-' + latest + '-ink)' : null"
        [matTooltip]="
          latest
            ? ('assessment.latestLevel'
              | transloco: { level: ('levels.' + latest + '.label' | transloco) })
            : ''
        "
        >{{ p.child.name }}</span
      >
      <span class="meta">{{ p.child.dateOfBirth | age }}</span>
      @if (measurements(); as m) {
        <span class="body" [matTooltip]="'assessment.lastMeasured' | transloco">
          @if (m.heightCm === null && m.weightKg === null) {
            {{ 'assessment.noMeasurements' | transloco }}
          } @else {
            @if (m.heightCm !== null) {
              {{ 'assessment.heightValue' | transloco: { value: m.heightCm } }}
            }
            @if (m.heightCm !== null && m.weightKg !== null) {
              ·
            }
            @if (m.weightKg !== null) {
              {{ 'assessment.weightValue' | transloco: { value: m.weightKg } }}
            }
          }
        </span>
      }
    </mat-checkbox>

    <ol class="tiles">
      @for (n of sessionNumbers; track n) {
        @let s = p.sessions.find((x) => x.session === n);
        @let title = 'assessment.sessionN' | transloco: { n };
        @let state = s ? 'done' : p.nextSession === n ? 'next' : 'none';
        @let label =
          title +
          ': ' +
          (s
            ? s.level
              ? ('levels.' + s.level + '.label' | transloco)
              : s.rawObservation
            : state === 'next'
              ? ('assessment.nextToAssess' | transloco)
              : ('assessment.notYet' | transloco));
        <!-- Only the remarks show on hover: the tile already says the level and date. -->
        <li
          class="tile"
          [attr.data-state]="state"
          [style.background]="s?.level ? 'var(--level-' + s?.level + '-soft)' : null"
          [attr.aria-label]="
            label +
            (s?.date ? ', ' + (s?.date | appDate) : '') +
            (s?.remarks ? ', ' + ('assessment.hasRemarks' | transloco) : '')
          "
          [matTooltip]="s?.remarks ?? ''"
        >
          @if (s?.remarks) {
            <mat-icon class="tile__note" svgIcon="notes" aria-hidden="true" />
          }
          <span class="tile__n" aria-hidden="true">{{
            'assessment.sessionShort' | transloco: { n }
          }}</span>
          @if (s) {
            <span class="tile__level" aria-hidden="true">{{
              s.level ? ('levels.' + s.level + '.label' | transloco) : s.rawObservation || '?'
            }}</span>
            @if (s.date) {
              <span class="tile__date" aria-hidden="true">{{ s.date | appDate }}</span>
            }
          } @else if (state === 'next') {
            <span class="tile__level" aria-hidden="true">{{
              'assessment.nextShort' | transloco
            }}</span>
          } @else {
            <span class="tile__level" aria-hidden="true">—</span>
          }
        </li>
      }
    </ol>

    @if (p.sessions.length) {
      <button
        mat-icon-button
        type="button"
        class="toggle"
        [attr.aria-expanded]="open()"
        [attr.aria-controls]="open() ? 'details-' + p.child.id : null"
        [attr.aria-label]="'assessment.details' | transloco: { name: p.child.name }"
        (click)="toggled.emit()"
      >
        <mat-icon [svgIcon]="open() ? 'chevron-up' : 'chevron-down'" aria-hidden="true" />
      </button>

      @if (open()) {
        <div class="details" [id]="'details-' + p.child.id">
          @for (s of p.sessions; track s.session) {
            <div class="detail" [style.grid-column]="s.session">
              <span class="detail__title">{{
                'assessment.sessionN' | transloco: { n: s.session }
              }}</span>
              @if (s.age) {
                <span>{{ 'assessment.ageValue' | transloco: { age: (s.age | age) } }}</span>
              }
              @if (s.heightCm !== null) {
                <span>{{ 'assessment.heightValue' | transloco: { value: s.heightCm } }}</span>
              }
              @if (s.weightKg !== null) {
                <span>{{ 'assessment.weightValue' | transloco: { value: s.weightKg } }}</span>
              }
            </div>
          }
          <!-- Remarks get the whole width: a quarter column is too narrow for sentences. -->
          @for (s of p.sessions; track s.session) {
            @if (s.remarks) {
              <p class="remark">
                <span class="remark__title">{{
                  'assessment.sessionN' | transloco: { n: s.session }
                }}</span>
                &ngsp;
                <span class="remark__text">“{{ s.remarks }}”</span>
              </p>
            }
          }
        </div>
      }
    }
  `,
  styles: `
    @use 'mixins' as *;

    // Phones: name and button on the first line, the four tiles under them, then the details.
    // Wider: one line per child, in the board's columns. The row is a size container: the
    // tiles follow its width (and the phone's text size), not the screen's.
    :host {
      container-type: inline-size;
      display: grid;
      grid-template-columns: minmax(0, 1fr) 40px;
      align-items: center;
      gap: var(--space-2) var(--space-3);
      padding: var(--space-2) var(--space-3) var(--space-3) var(--space-1);
      transition: background-color 0.15s;

      @include up(md) {
        grid-template-columns: var(--board-columns);
        padding-block: var(--space-2);
      }
    }
    :host(.is-selected) {
      background: var(--color-primary-softer);
    }

    .who {
      min-width: 0;

      // The label (name + age) fills its cell so all of it is tappable.
      ::ng-deep .mdc-form-field {
        width: 100%;
      }
      ::ng-deep label {
        display: flex;
        flex: 1;
        flex-direction: column;
        min-width: 0;
        cursor: pointer;
      }
    }
    // In the colour of the latest level (see the legend); dark before the first result.
    .name {
      overflow: hidden;
      color: var(--color-text-strong);
      font-weight: 700;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .meta {
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    // Physical and motor competencies: the last recorded height and weight.
    .body {
      color: var(--color-text);
      font-size: var(--text-xs);
      font-weight: 600;
    }

    .tiles {
      display: grid;
      grid-column: 1 / -1;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 6px;
      margin: 0;
      padding: 0 0 0 var(--space-1);
      list-style: none;

      @include up(md) {
        grid-column: auto;
        gap: var(--space-2);
        padding: 0;
      }
    }
    // A narrow row (the smallest phones, or large text): two tiles a line, so a level's name
    // ("Progressing") and its date fit in each.
    @container (max-width: 19rem) {
      .tiles {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    .tile {
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: center;
      min-height: 48px;
      padding: 4px 2px;
      border: 1px solid transparent;
      border-radius: var(--radius-sm);
      color: var(--level-text);
      text-align: center;
      line-height: 1.2;
      cursor: default;

      &[data-state='next'] {
        border: 2px dashed var(--color-primary);
        color: var(--color-on-primary-soft);
      }
      &[data-state='none'] {
        border-color: var(--color-border);
        color: var(--color-text-muted);
      }
    }
    // This assessment has remarks (read them on hover or in the details).
    .tile__note {
      position: absolute;
      top: 3px;
      right: 3px;
      width: 14px;
      height: 14px;
      opacity: 0.7;
    }
    // The column header says which assessment it is on wide screens. Small text on the level
    // colours stays at full strength: faded, it is too faint on Progressing.
    .tile__n {
      font-size: 0.68rem;
      font-weight: 700;

      @include up(md) {
        display: none;
      }
    }
    // A word too long for the tile breaks rather than running into the next tile.
    .tile__level {
      font-size: var(--text-xs);
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    // One line even in a phone's narrow tile.
    .tile__date {
      font-size: 0.65rem;
      white-space: nowrap;
    }

    .toggle {
      grid-row: 1;
      grid-column: 2;

      @include up(md) {
        grid-row: auto;
        grid-column: auto;
      }
    }

    // Phones: a line per assessment. Wider: under the tiles, in the same columns.
    .details {
      grid-column: 1 / -1;
      margin-left: var(--space-2);
      color: var(--color-text);
      font-size: var(--text-xs);

      @include up(md) {
        display: grid;
        grid-column: 2;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: var(--space-2);
        margin: 0;
      }
    }
    .detail {
      display: flex;
      flex-wrap: wrap;
      gap: 2px var(--space-2);
      padding-block: 6px;

      & + & {
        border-top: 1px solid var(--color-border);
      }

      @include up(md) {
        flex-direction: column;
        align-items: center;
        padding: 0 6px;
        text-align: center;

        & + & {
          border-top: 0;
        }
      }
    }
    .detail__title {
      font-weight: 700;

      @include up(md) {
        display: none;
      }
    }
    .remark {
      grid-column: 1 / -1;
      margin: 0;
      padding-block: 6px;
      border-top: 1px solid var(--color-border);

      @include up(md) {
        padding-inline: 6px;
      }
    }
    .remark__title {
      margin-inline-end: var(--space-2);
      font-weight: 700;
    }
    .remark__text {
      color: var(--color-text-muted);
      font-style: italic;
    }
  `,
  host: { '[class.is-selected]': 'selected()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssessmentChildRow {
  readonly progress = input.required<ChildProgress>();
  readonly selected = input(false);
  /** While the list reloads, nothing can be ticked. */
  readonly disabled = input(false);
  readonly open = input(false);
  /** Physical and motor competencies record height and weight: the last ones show by the name. */
  readonly measured = input(false);
  readonly selectedChange = output<boolean>();
  readonly toggled = output();

  protected readonly sessionNumbers = SESSION_NUMBERS;
  protected readonly latestLevel = computed(() => this.progress().sessions.at(-1)?.level ?? null);
  protected readonly measurements = computed(() =>
    this.measured() ? lastMeasurements(this.progress()) : null,
  );
}
