import { Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  type Translation,
  type TranslocoLoader,
  TranslocoService,
  provideTransloco,
} from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { AgePipe } from './age-pipe';

@Injectable()
class Loader implements TranslocoLoader {
  getTranslation(): Promise<Translation> {
    return Promise.resolve({
      age: {
        years: { one: '{{count}} year', other: '{{count}} years' },
        months: { one: '{{count}} month', other: '{{count}} months' },
        yearsMonths: '{{years}} {{months}}',
      },
    });
  }
}

async function setup(): Promise<AgePipe> {
  TestBed.configureTestingModule({
    providers: [
      AgePipe,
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
  return TestBed.inject(AgePipe);
}

describe('AgePipe', () => {
  it('writes the age out in words', async () => {
    const age = await setup();
    expect(age.transform({ years: 5, months: 7 })).toBe('5 years 7 months');
    expect(age.transform({ years: 1, months: 1 })).toBe('1 year 1 month');
  });

  it('leaves out a part that is zero', async () => {
    const age = await setup();
    expect(age.transform({ years: 4, months: 0 })).toBe('4 years');
    expect(age.transform({ years: 0, months: 9 })).toBe('9 months');
  });

  it('reads the stored form and a date of birth', async () => {
    const age = await setup();
    expect(age.transform('5y 2m')).toBe('5 years 2 months');
    expect(age.transform('2020-03-10', '2026-10-19')).toBe('6 years 7 months');
  });
});
