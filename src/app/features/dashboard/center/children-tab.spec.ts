import { Injectable } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  type Translation,
  type TranslocoLoader,
  TranslocoService,
  provideTransloco,
} from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { provideAppIcons } from '@core/icons/icons';
import type { SessionNumber } from '@core/models/assessment';
import type { ChangeCounts, LevelCounts } from '@core/models/dashboard';

import type { ChildRow } from '../model/center-model';
import { overallChange } from '../model/levels';
import { selection } from '../model/sessions';
import { ChildrenTab } from './children-tab';

@Injectable()
class Loader implements TranslocoLoader {
  getTranslation(): Promise<Translation> {
    return Promise.resolve({
      dashboard: {
        children: {
          filter: { help: 'Need help', better: 'Got better', all: 'All', pending: 'Pending' },
          betterEmpty: 'No one yet.',
          betterNeedsTwo: 'Choose two assessments.',
        },
      },
    });
  }
}

const row = (
  id: number,
  changes: ChangeCounts | null,
  levels: LevelCounts = { beginning: 0, progressing: 0, advancing: 17, schoolReady: 0 },
): ChildRow => ({
  child: { id, name: `Child ${id}`, gender: 'Girl', dateOfBirth: '2021-01-01' },
  assessed: 17,
  total: 17,
  status: 'complete',
  levels,
  changes,
  change: changes && overallChange(changes),
  needHelp: 0,
  focus: false,
  score: 0,
});

let fixture: ComponentFixture<ChildrenTab>;

async function render(
  sessions: SessionNumber[],
  rows: ChildRow[],
  { filter = 'better', canAssess = false } = {},
): Promise<HTMLElement> {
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
  fixture = TestBed.createComponent(ChildrenTab);
  fixture.componentRef.setInput('rows', rows);
  fixture.componentRef.setInput('chosen', selection(sessions)!);
  fixture.componentRef.setInput('filter', filter);
  fixture.componentRef.setInput('canAssess', canAssess);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

const text = (el: Element | null) => el?.textContent?.replace(/\s+/g, ' ').trim();
const chips = (root: HTMLElement) => Array.from(root.querySelectorAll('.chip')).map(text);
const names = (root: HTMLElement) => Array.from(root.querySelectorAll('.row__name')).map(text);

describe('ChildrenTab', () => {
  it('lists the children who got better since the first chosen assessment', async () => {
    const root = await render(
      [1, 2],
      [row(1, { up: 2, same: 15, down: 1 }), row(2, { up: 1, same: 15, down: 1 })],
    );
    expect(chips(root)).toEqual(['Need help 0', 'Got better 1', 'All 2', 'Pending 0']);
    expect(names(root)).toEqual(['Child 1']);
  });

  it('keeps the Got better filter with one assessment, and says what it needs', async () => {
    const root = await render([2], [row(1, null)]);
    expect(chips(root)).toEqual(['Need help 0', 'Got better –', 'All 1', 'Pending 0']);
    expect(names(root)).toEqual([]);
    expect(text(root.querySelector('.empty'))).toBe('Choose two assessments.');
  });

  it("shows each child's skills per level and how many went up or down", async () => {
    const root = await render(
      [1, 2],
      [
        row(
          1,
          { up: 3, same: 12, down: 2 },
          { beginning: 2, progressing: 9, advancing: 5, schoolReady: 1 },
        ),
      ],
      { filter: 'all' },
    );
    expect(Array.from(root.querySelectorAll('app-level-tally .count')).map(text)).toEqual([
      '2',
      '9',
      '5',
      '1',
    ]);
    expect(Array.from(root.querySelectorAll('app-change-tally .way')).map(text)).toEqual([
      '3',
      '2',
    ]);
  });

  it('offers workers to assess a child with skills still to assess, in their details', async () => {
    const pending: ChildRow = { ...row(7, null), status: 'partial', assessed: 3 };
    const rows = [pending, row(8, null)];

    const root = await render([1], rows, { filter: 'all', canAssess: true });
    const buttons = root.querySelectorAll<HTMLButtonElement>('button.assess');
    expect(buttons).toHaveLength(1);
    const assessed: number[] = [];
    const opened: number[] = [];
    fixture.componentInstance.assess.subscribe((id) => assessed.push(id));
    fixture.componentInstance.open.subscribe((id) => opened.push(id));
    buttons[0].click();
    expect(assessed).toEqual([7]);
    expect(opened).toEqual([]);

    TestBed.resetTestingModule();
    const official = await render([1], rows, { filter: 'all' });
    expect(official.querySelector('button.assess')).toBeNull();
  });
});
