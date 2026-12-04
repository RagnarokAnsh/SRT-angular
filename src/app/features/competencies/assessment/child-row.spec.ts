import { Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  type Translation,
  type TranslocoLoader,
  TranslocoService,
  provideTransloco,
} from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { provideAppIcons } from '@core/icons/icons';
import type { SessionResult } from '@core/models/assessment';

import type { ChildProgress } from './assessment-model';
import { AssessmentChildRow } from './child-row';

@Injectable()
class Loader implements TranslocoLoader {
  getTranslation(): Promise<Translation> {
    return Promise.resolve({
      levels: { progressing: { label: 'Progressing' }, advancing: { label: 'Advancing' } },
      assessment: {
        sessionN: 'Assessment {{n}}',
        sessionShort: 'A{{n}}',
        nextShort: 'Next',
        heightValue: 'Height {{value}} cm',
        weightValue: 'Weight {{value}} kg',
        noMeasurements: 'No height or weight yet',
      },
    });
  }
}

function session(n: 1 | 2, level: SessionResult['level'], extra: Partial<SessionResult> = {}) {
  return {
    session: n,
    level,
    rawObservation: '',
    date: `2026-0${n + 6}-05`,
    remarks: '',
    age: null,
    heightCm: null,
    weightKg: null,
    ...extra,
  } as SessionResult;
}

const progress: ChildProgress = {
  child: {
    id: 7,
    name: 'Asha',
    dateOfBirth: '2021-03-01',
    symbol: '',
    heightCm: 98,
    weightKg: 14,
    language: '',
    anganwadiId: 1,
    centerName: null,
    gender: 'Girl',
    awwId: null,
  },
  sessions: [
    session(1, 'progressing'),
    session(2, 'advancing', { remarks: 'Holds the crayon well.', heightCm: 99 }),
  ],
  nextSession: 3,
};

async function render(inputs: { open?: boolean; measured?: boolean } = {}) {
  TestBed.configureTestingModule({
    providers: [
      provideAppIcons(),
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
  const fixture = TestBed.createComponent(AssessmentChildRow);
  fixture.componentRef.setInput('progress', progress);
  fixture.componentRef.setInput('open', inputs.open ?? false);
  fixture.componentRef.setInput('measured', inputs.measured ?? false);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

const text = (el: Element | null) => el?.textContent?.replace(/\s+/g, ' ').trim();

describe('AssessmentChildRow', () => {
  it('shows a tile per assessment: done, next and not yet', async () => {
    const root = await render();
    const tiles = Array.from(root.querySelectorAll('.tile'));
    expect(tiles.map((t) => t.getAttribute('data-state'))).toEqual([
      'done',
      'done',
      'next',
      'none',
    ]);
    expect(text(tiles[1].querySelector('.tile__level'))).toBe('Advancing');
    expect(text(tiles[2].querySelector('.tile__level'))).toBe('Next');
    // Only the assessment with remarks carries the note mark.
    expect(tiles.map((t) => !!t.querySelector('.tile__note'))).toEqual([false, true, false, false]);
  });

  it('shows only the remarks on hover, and nothing for an assessment without them', async () => {
    const root = await render();
    const hover = Array.from(root.querySelectorAll('.tile')).map((tile) => {
      const id = tile.getAttribute('aria-describedby');
      return id ? text(document.getElementById(id)) : null;
    });
    expect(hover).toEqual([null, 'Holds the crayon well.', null, null]);
  });

  it('colours the name by the latest level', async () => {
    const root = await render();
    const name = root.querySelector<HTMLElement>('.name')!;
    expect(name.style.color).toBe('var(--level-advancing-ink)');
  });

  it('keeps the details closed until asked, then shows remarks on a line of their own', async () => {
    expect((await render()).querySelector('.details')).toBeNull();
    TestBed.resetTestingModule();

    const root = await render({ open: true });
    const remarks = Array.from(root.querySelectorAll('.remark'));
    expect(remarks.map(text)).toEqual(['Assessment 2 “Holds the crayon well.”']);
    expect(text(root.querySelector('.detail:nth-child(2)'))).toContain('Height 99 cm');
  });

  it('shows the last height and weight by the name only for measured competencies', async () => {
    expect((await render()).querySelector('.body')).toBeNull();
    TestBed.resetTestingModule();

    const root = await render({ measured: true });
    expect(text(root.querySelector('.body'))).toBe('Height 99 cm · Weight 14 kg');
  });
});
