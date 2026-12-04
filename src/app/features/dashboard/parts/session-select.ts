import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  viewChild,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatSelect, MatSelectModule } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';

import { SESSION_NUMBERS, type SessionNumber } from '@core/models/assessment';

import type { SessionSelection } from '../model/sessions';

/**
 * Which assessments the dashboard shows: a dropdown of A1–A4 where several can be ticked,
 * in the shared field look. Assessments without results can't be chosen; one still under way
 * is marked. At least one always stays chosen.
 */
@Component({
  selector: 'app-session-select',
  imports: [MatIconModule, MatSelectModule, TranslocoPipe],
  template: `
    <span class="label" aria-hidden="true">{{ 'dashboard.sessions.label' | transloco }}</span>
    <div class="box">
      <mat-select
        class="field-select"
        multiple
        [value]="value().sessions"
        [aria-label]="'dashboard.sessions.label' | transloco"
        (selectionChange)="change($event.value)"
      >
        <mat-select-trigger>
          <mat-icon class="icon" svgIcon="calendar-check" aria-hidden="true" />
          @for (n of value().sessions; track n) {
            {{ $first ? '' : ' · ' }}{{ 'dashboard.sessionShort' | transloco: { n } }}
          }
          @if (value().from !== null) {
            <span class="trigger__hint"
              >({{
                'dashboard.sessions.compared' | transloco: { from: value().from, to: value().to }
              }})</span
            >
          }
        </mat-select-trigger>
        @for (option of options(); track option.session) {
          <mat-option [value]="option.session" [disabled]="!option.hasData">
            {{ 'dashboard.sessions.option' | transloco: { n: option.session } }}
            @if (option.underway) {
              <span class="option__hint">· {{ 'dashboard.sessions.underway' | transloco }}</span>
            } @else if (!option.hasData) {
              <span class="option__hint">· {{ 'dashboard.sessions.none' | transloco }}</span>
            }
          </mat-option>
        }
      </mat-select>
    </div>
  `,
  styles: `
    @use 'field' as *;

    :host {
      @include field-host;
    }
    .label {
      @include field-label;
    }
    .box {
      @include field-box;

      padding: 0;
      cursor: pointer;
    }
    // Inside the select, so the select and its list span the whole box.
    .icon {
      width: 20px;
      height: 20px;
      margin-inline-end: var(--space-2);
      color: var(--color-text-muted);
      vertical-align: -4px;
    }
    .trigger__hint,
    .option__hint {
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    .trigger__hint {
      margin-inline-start: var(--space-1);
    }
  `,
  // A click on the label or anywhere in the box opens the list (the keyboard reaches the select).
  host: { '(click)': 'onClick($event)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SessionSelect {
  /** Sessions with results; those still under way are marked. */
  readonly available = input.required<readonly SessionNumber[]>();
  readonly underway = input<readonly SessionNumber[]>([]);
  readonly value = input.required<SessionSelection>();
  readonly picked = output<SessionNumber[]>();

  protected readonly options = computed(() =>
    SESSION_NUMBERS.map((session) => ({
      session,
      hasData: this.available().includes(session),
      underway: this.underway().includes(session),
    })),
  );

  private readonly select = viewChild.required(MatSelect);

  protected onClick(event: MouseEvent): void {
    const target = event.target as Element;
    // The list is drawn inside the field (a popover): a tap on it, or on the backdrop that
    // closes it, bubbles up here and must not open it again.
    if (target.closest('.cdk-overlay-backdrop, .cdk-overlay-pane')) return;
    if (!target.closest('.label, .box')) return;
    const select = this.select();
    if (select.panelOpen) return;
    select.focus();
    select.open();
  }

  protected change(value: SessionNumber[] | null): void {
    // Unticking the last session keeps it: there is always something to show.
    this.picked.emit(value?.length ? value : [...this.value().sessions]);
  }
}
