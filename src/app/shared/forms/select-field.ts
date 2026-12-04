import { ChangeDetectionStrategy, Component, effect, input, model, viewChild } from '@angular/core';
import type { ErrorStateMatcher } from '@angular/material/core';
import { MatSelect, MatSelectModule } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';

import type { TranslationParams } from '@core/i18n/params';

import { FieldControl } from './field-control';
import { ValidationMessagePipe } from './validation-message-pipe';

/** One choice of an app-select-field: its words as given (`label`) or translated (`key`). */
export interface FieldOption<T = unknown> {
  value: T;
  label?: string;
  key?: string;
  params?: TranslationParams;
  disabled?: boolean;
}

/**
 * The app's dropdown, in the shared field look of styles/_field.scss (a Material select
 * without the Material form field). Use it with `formControlName` / `[formControl]`, or
 * `[(value)]` on its own (list filters). Values are matched with `===`.
 */
@Component({
  selector: 'app-select-field',
  imports: [MatSelectModule, TranslocoPipe, ValidationMessagePipe],
  template: `
    <span
      class="label"
      [class.visually-hidden]="hideLabel()"
      [id]="id + '-label'"
      aria-hidden="true"
      >{{ label() }}
      @if (isRequired()) {
        <span class="required">*</span>
      }
    </span>
    <div class="box" [class.box--invalid]="showError()" [class.box--disabled]="disabled()">
      <mat-select
        class="field-select"
        [id]="id"
        [value]="value()"
        [disabled]="disabled()"
        [required]="isRequired()"
        [placeholder]="placeholder() ?? ''"
        [aria-label]="label()"
        [errorStateMatcher]="errorState"
        (selectionChange)="pick($event.value)"
        (openedChange)="$event || onTouched()"
      >
        @for (option of options(); track $index) {
          <mat-option [value]="option.value" [disabled]="option.disabled ?? false">{{
            option.key ? (option.key | transloco: option.params) : option.label
          }}</mat-option>
        }
      </mat-select>
    </div>
    @if (showError() || hint()) {
      <div class="notes">
        @if (showError()) {
          <p class="error" [id]="id + '-error'">{{ error() || (errors() | validationMessage) }}</p>
        } @else {
          <p class="hint" [id]="id + '-hint'">{{ hint() }}</p>
        }
      </div>
    }
  `,
  styles: `
    @use 'field' as *;

    :host {
      @include field-host;
    }
    .label {
      @include field-label;
    }
    .required {
      color: var(--color-danger);
    }
    .box {
      @include field-box;

      padding: 0;
      cursor: pointer;
    }
    .box--invalid {
      @include field-box-invalid;
    }
    .box--disabled {
      @include field-box-disabled;

      cursor: not-allowed;
    }
    .notes {
      @include field-notes;
    }
  `,
  // A click on the label or anywhere in the box opens the list (the keyboard reaches the select).
  host: { '(click)': 'onClick($event)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectField<T = unknown> extends FieldControl<T | null> {
  readonly options = input.required<readonly FieldOption<T>[]>();
  /** Shown while nothing is chosen. */
  readonly placeholder = input<string | null | undefined>(null);
  readonly value = model<T | null>(null);

  private readonly select = viewChild.required(MatSelect);
  /** Material's select marks itself invalid (red arrow, `aria-invalid`) when the field does. */
  protected readonly errorState: ErrorStateMatcher = { isErrorState: () => this.showError() };

  constructor() {
    super();
    // The select is the focused element: it gets the hint or error read with it.
    effect(() => {
      const id = this.describedBy();
      this.select().setDescribedByIds(id ? [id] : []);
    });
  }

  writeValue(value: unknown): void {
    this.value.set((value ?? null) as T | null);
  }

  protected onClick(event: MouseEvent): void {
    const target = event.target as Element;
    // The list is drawn inside the field (a popover): a tap on it, or on the backdrop that
    // closes it, bubbles up here and must not open it again.
    if (target.closest('.cdk-overlay-backdrop, .cdk-overlay-pane')) return;
    if (!target.closest('.label, .box')) return;
    const select = this.select();
    if (select.disabled || select.panelOpen) return;
    select.focus();
    select.open();
  }

  protected pick(value: T | null): void {
    this.value.set(value);
    this.onChange(value);
    this.onTouched();
  }
}
