import { ChangeDetectionStrategy, Component, Injectable, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  type Translation,
  type TranslocoLoader,
  TranslocoService,
  provideTransloco,
} from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { type FieldOption, SelectField } from './select-field';
import { TextField } from './text-field';

@Injectable()
class Loader implements TranslocoLoader {
  getTranslation(): Promise<Translation> {
    return Promise.resolve({ validation: { required: 'This field is required.' } });
  }
}

@Component({
  imports: [ReactiveFormsModule, TextField, SelectField],
  template: `
    <app-text-field label="Name" hint="As on the register" [formControl]="name" />
    <app-text-field label="Search" [(value)]="query" />
    <app-select-field label="Centre" [formControl]="center" [options]="centers" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly name = new FormControl('Asha', { nonNullable: true, validators: Validators.required });
  readonly query = signal('');
  readonly center = new FormControl<number | null>(2);
  readonly centers: FieldOption<number>[] = [
    { value: 1, label: 'Centre One' },
    { value: 2, label: 'Centre Two' },
  ];
}

async function setup() {
  TestBed.configureTestingModule({
    providers: [
      provideTransloco({
        config: {
          availableLangs: ['en'],
          defaultLang: 'en',
          missingHandler: { logMissingKey: false },
        },
        loader: Loader,
      }),
    ],
  });
  await firstValueFrom(TestBed.inject(TranslocoService).load('en'));
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  const [name, search] = Array.from(root.querySelectorAll('input'));
  return { fixture, host: fixture.componentInstance, root, name, search };
}

function type(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

describe('TextField', () => {
  it('shows the control value and writes back what is typed', async () => {
    const { fixture, host, name } = await setup();
    expect(name.value).toBe('Asha');

    type(name, 'Asha Devi');
    expect(host.name.value).toBe('Asha Devi');

    host.name.setValue('Rina');
    await fixture.whenStable();
    expect(name.value).toBe('Rina');
  });

  it('labels the box and marks it required from the validator', async () => {
    const { root, name } = await setup();
    const label = root.querySelector<HTMLLabelElement>('app-text-field label')!;
    expect(label.htmlFor).toBe(name.id);
    expect(label.textContent).toContain('*');
    expect(name.getAttribute('aria-required')).toBe('true');
  });

  it('shows the error in place of the hint only once the field is touched', async () => {
    const { fixture, host, root, name } = await setup();
    type(name, '');
    await fixture.whenStable();
    expect(root.querySelector('.error')).toBeNull();
    expect(root.querySelector('.hint')?.textContent).toContain('As on the register');

    name.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(host.name.touched).toBe(true);
    expect(root.querySelector('.error')?.textContent).toContain('This field is required.');
    expect(root.querySelector('.hint')).toBeNull();
    expect(name.getAttribute('aria-invalid')).toBe('true');
    expect(name.getAttribute('aria-describedby')).toBe(root.querySelector('.error')!.id);
  });

  it('follows the disabled state of the control', async () => {
    const { fixture, host, name } = await setup();
    host.name.disable();
    await fixture.whenStable();
    expect(name.disabled).toBe(true);
  });

  it('works without a form through [(value)]', async () => {
    const { host, search } = await setup();
    type(search, 'ani');
    expect(host.query()).toBe('ani');
  });
});

describe('SelectField', () => {
  it('shows the chosen option and takes values from the control', async () => {
    const { fixture, host, root } = await setup();
    const value = () => root.querySelector('app-select-field .mat-mdc-select-value')!.textContent;
    expect(value()).toContain('Centre Two');

    host.center.setValue(1);
    await fixture.whenStable();
    expect(value()).toContain('Centre One');
  });
});
