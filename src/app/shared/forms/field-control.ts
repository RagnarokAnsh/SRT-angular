import {
  type AfterContentInit,
  DestroyRef,
  Directive,
  type DoCheck,
  booleanAttribute,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  type ControlValueAccessor,
  NgControl,
  type ValidationErrors,
  Validators,
} from '@angular/forms';

let nextId = 0;

/** `undefined` when not set, so `required` can fall back to the control's validators. */
function optionalBoolean(value: unknown): boolean | undefined {
  return value === undefined ? undefined : booleanAttribute(value);
}

/**
 * What app-text-field and app-select-field share: the form wiring (they are their own value
 * accessor, so `formControlName` / `[formControl]` go on the field itself), the ids, the
 * label, hint and error. An error shows once the field is touched; every form marks all its
 * fields touched when it is sent.
 */
@Directive()
export abstract class FieldControl<T> implements ControlValueAccessor, AfterContentInit, DoCheck {
  readonly label = input.required<string>();
  /** Keeps the label for screen readers only (search boxes, toolbar filters). */
  readonly hideLabel = input(false, { transform: booleanAttribute });
  readonly hint = input<string | null | undefined>(null);
  /** The caller's own message, shown in place of the control's errors. */
  readonly error = input<string | null | undefined>(null);
  /** Shows the asterisk; by default when the control has `Validators.required`. */
  readonly required = input<boolean | undefined, unknown>(undefined, {
    transform: optionalBoolean,
  });

  protected readonly id = `field-${++nextId}`;
  protected readonly ngControl = inject(NgControl, { self: true, optional: true });
  protected readonly disabled = signal(false);
  protected readonly errors = signal<ValidationErrors | null>(null);
  private readonly invalidTouched = signal(false);
  private readonly hasRequired = signal(false);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly isRequired = computed(() => this.required() ?? this.hasRequired());
  protected readonly showError = computed(() => !!this.error() || this.invalidTouched());
  protected readonly describedBy = computed(() => {
    if (this.showError()) return `${this.id}-error`;
    return this.hint() ? `${this.id}-hint` : null;
  });

  protected onChange: (value: T) => void = () => undefined;
  protected onTouched: () => void = () => undefined;

  constructor() {
    if (this.ngControl) this.ngControl.valueAccessor = this;
  }

  // `formControlName` attaches its control only after this field's own init hooks.
  ngAfterContentInit(): void {
    this.ngControl?.control?.events
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.sync());
    this.sync();
  }

  ngDoCheck(): void {
    this.sync();
  }

  abstract writeValue(value: unknown): void;

  registerOnChange(fn: (value: T) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  private sync(): void {
    const control = this.ngControl?.control;
    if (!control) return;
    this.invalidTouched.set(control.invalid && control.touched);
    this.errors.set(control.errors);
    this.hasRequired.set(control.hasValidator(Validators.required));
  }
}
