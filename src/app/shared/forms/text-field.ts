import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  input,
  model,
  numberAttribute,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

import { FieldControl } from './field-control';
import { ValidationMessagePipe } from './validation-message-pipe';

export type TextFieldType = 'text' | 'email' | 'password' | 'search' | 'date' | 'tel';

/**
 * The app's text box (a textarea when `rows` is set), in the shared field look of
 * styles/_field.scss. Use it with `formControlName` / `[formControl]`, or `[(value)]` on its
 * own (search boxes). Content marked `fieldSuffix` goes at the end of the box (a show-password
 * button). The value is always a string.
 */
@Component({
  selector: 'app-text-field',
  imports: [MatIconModule, ValidationMessagePipe],
  template: `
    <label class="label" [class.visually-hidden]="hideLabel()" [for]="id"
      >{{ label() }}
      @if (isRequired()) {
        <span class="required" aria-hidden="true">*</span>
      }
    </label>
    <div
      class="box"
      [class.box--invalid]="showError()"
      [class.box--disabled]="disabled()"
      [class.box--area]="rows() > 0"
    >
      @if (icon(); as icon) {
        <mat-icon class="icon" [svgIcon]="icon" aria-hidden="true" />
      }
      @if (rows() > 0) {
        <textarea
          class="control"
          [id]="id"
          [rows]="rows()"
          [value]="value()"
          [disabled]="disabled()"
          [readOnly]="readonly()"
          [attr.placeholder]="placeholder() || null"
          [attr.maxlength]="maxlength()"
          [attr.autocomplete]="autocomplete()"
          [attr.autocapitalize]="autocapitalize()"
          [attr.spellcheck]="spellcheck()"
          [attr.aria-describedby]="describedBy()"
          [attr.aria-invalid]="showError() || null"
          [attr.aria-required]="isRequired() || null"
          (input)="update($any($event.target).value)"
          (blur)="onTouched()"
        ></textarea>
      } @else {
        <input
          class="control"
          [id]="id"
          [type]="type()"
          [value]="value()"
          [disabled]="disabled()"
          [readOnly]="readonly()"
          [attr.placeholder]="placeholder() || null"
          [attr.maxlength]="maxlength()"
          [attr.min]="min()"
          [attr.max]="max()"
          [attr.list]="list()"
          [attr.inputmode]="inputmode()"
          [attr.autocomplete]="autocomplete()"
          [attr.autocapitalize]="autocapitalize()"
          [attr.spellcheck]="spellcheck()"
          [attr.aria-describedby]="describedBy()"
          [attr.aria-invalid]="showError() || null"
          [attr.aria-required]="isRequired() || null"
          (input)="update($any($event.target).value)"
          (blur)="onTouched()"
        />
      }
      <span class="suffix"><ng-content select="[fieldSuffix]" /></span>
    </div>
    @if (showError() || hint() || (counter() && maxlength())) {
      <div class="notes">
        @if (showError()) {
          <p class="error" [id]="id + '-error'">{{ error() || (errors() | validationMessage) }}</p>
        } @else if (hint()) {
          <p class="hint" [id]="id + '-hint'">{{ hint() }}</p>
        }
        @if (counter() && maxlength(); as max) {
          <p class="counter" aria-hidden="true">{{ value().length }} / {{ max }}</p>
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
    }
    .box--invalid {
      @include field-box-invalid;
    }
    .box--disabled {
      @include field-box-disabled;
    }
    .box--area {
      align-items: flex-start;
    }
    .icon {
      flex: none;
      width: 20px;
      height: 20px;
      color: var(--color-text-muted);
    }
    .box--area .icon {
      margin-top: 13px;
    }
    .control {
      @include field-control;
    }
    textarea.control {
      padding-block: 12px;
      resize: vertical;
    }
    // A 44px icon button fits the 48px box; it sits closer to the edge than text does.
    .suffix {
      display: flex;
      flex: none;
      margin-inline-end: -8px;

      &:empty {
        display: none;
      }
    }
    .notes {
      @include field-notes;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TextField extends FieldControl<string> {
  readonly type = input<TextFieldType>('text');
  /** An icon at the start of the box. */
  readonly icon = input<string | null>(null);
  readonly placeholder = input<string | null | undefined>(null);
  readonly autocomplete = input('off');
  readonly inputmode = input<string | null>(null);
  readonly autocapitalize = input<string | null>(null);
  readonly spellcheck = input<boolean | null, unknown>(null, {
    transform: (v: unknown) => (v === null || v === undefined ? null : booleanAttribute(v)),
  });
  readonly maxlength = input<number | null>(null);
  readonly min = input<string | number | null>(null);
  readonly max = input<string | number | null>(null);
  /** The id of a `<datalist>` of suggestions. */
  readonly list = input<string | null>(null);
  /** Lines of a textarea; 0 for a one-line box. */
  readonly rows = input(0, { transform: numberAttribute });
  readonly readonly = input(false, { transform: booleanAttribute });
  /** Shows "12 / 500" under the box (needs `maxlength`). */
  readonly counter = input(false, { transform: booleanAttribute });
  readonly value = model('');

  writeValue(value: unknown): void {
    this.value.set(value === null || value === undefined ? '' : String(value));
  }

  protected update(value: string): void {
    this.value.set(value);
    this.onChange(value);
  }
}
