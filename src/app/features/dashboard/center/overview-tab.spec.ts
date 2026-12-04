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
import type { Competency, Domain } from '@core/models/competency';
import type { CenterDashboardData, ChildResult, DashboardChild } from '@core/models/dashboard';
import { LEVELS } from '@core/models/level';

import { CenterIndex, centerView } from '../model/center-model';
import { selection } from '../model/sessions';
import { OverviewTab } from './overview-tab';

@Injectable()
class Loader implements TranslocoLoader {
  getTranslation(): Promise<Translation> {
    return Promise.resolve({
      levels: {
        beginning: { label: 'Beginning' },
        progressing: { label: 'Progressing' },
        advancing: { label: 'Advancing' },
        schoolReady: { label: 'School Ready' },
      },
      assessment: { sessionN: 'Assessment {{n}}' },
      dashboard: {
        notAssessed: 'Not assessed',
        sessionShort: 'A{{n}}',
        sessions: { option: 'Assessment {{n}}' },
        help: { childCount: { one: '{{count}} child', other: '{{count}} children' } },
      },
    });
  }
}

const skill: Competency = {
  id: 1,
  name: 'Classification',
  description: '',
  domainId: 1,
  domainName: 'Cognitive',
  slug: 'classification',
};
const domains: Domain[] = [{ id: 1, name: 'Cognitive', slug: 'cognitive', competencies: [skill] }];

const child = (id: number): DashboardChild => ({
  id,
  name: `Child ${id}`,
  gender: 'Girl',
  dateOfBirth: '2021-01-01',
});

/** A level 1–4 in the one skill. */
const result = (childId: number, session: SessionNumber, level: number): ChildResult => ({
  childId,
  competencyId: 1,
  session,
  level: LEVELS[level - 1],
  date: '2026-07-01',
});

// Assessment 1: two children at Beginning, one Progressing. Assessment 2: one at Beginning,
// two Advancing. A fourth child is never assessed.
const data: CenterDashboardData = {
  center: {
    id: 1,
    name: 'Centre',
    code: 'C-1',
    project: 'P',
    sector: 'S',
    district: 'D',
    state: 'St',
    workers: [],
  },
  children: [child(1), child(2), child(3), child(4)],
  results: [
    result(1, 1, 1),
    result(2, 1, 1),
    result(3, 1, 2),
    result(1, 2, 1),
    result(2, 2, 3),
    result(3, 2, 3),
  ],
};

let fixture: ComponentFixture<OverviewTab>;

async function render(): Promise<HTMLElement> {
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
  fixture = TestBed.createComponent(OverviewTab);
  fixture.componentRef.setInput(
    'view',
    centerView(new CenterIndex(data, domains), selection([1, 2])!),
  );
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();
const card = () => document.querySelector('.bar-card');
/** Each line of the card, cell by cell. */
const lines = () =>
  Array.from(card()?.querySelectorAll('.bar-card__row') ?? []).map((row) =>
    Array.from(row.children).map(text),
  );

async function openDomain(root: HTMLElement): Promise<void> {
  root.querySelector<HTMLElement>('.head__toggle')!.click();
  await fixture.whenStable();
}

async function point(part: Element, pointerType = 'mouse'): Promise<void> {
  part.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType }));
  await fixture.whenStable();
}

describe('OverviewTab domains and skill bars', () => {
  it('shows a domain by name only, its skills with bars once opened', async () => {
    const root = await render();
    expect(text(root.querySelector('.summary .head__name'))).toBe('Cognitive');
    expect(root.querySelectorAll('.summary .bar')).toHaveLength(0);
    await openDomain(root);
    expect(root.querySelectorAll('.skill .bar')).toHaveLength(2);
  });

  it('counts all the children in the overall card', async () => {
    const root = await render();
    expect(text(root.querySelector('.card__total-count'))).toBe('4');
  });

  it('shows each assessment card as children per level, with no level numbers', async () => {
    const root = await render();
    const cards = Array.from(root.querySelectorAll('.cards__sessions article'));
    expect(cards).toHaveLength(2);
    expect(Array.from(cards[0].querySelectorAll('.level .count')).map(text)).toEqual([
      '2',
      '1',
      '0',
      '0',
    ]);
    expect(Array.from(cards[0].querySelectorAll('.level .mark')).map(text)).toEqual([
      '',
      '',
      '',
      '',
    ]);
  });

  it('show no numbers until a bar is pointed at, then its card against the assessment before', async () => {
    const root = await render();
    await openDomain(root);
    const bars = root.querySelectorAll('.skill .bar');
    expect(bars).toHaveLength(2);
    expect(root.querySelector('.bar__value')).toBeNull();
    expect(card()).toBeNull();

    await point(bars[1].querySelector('[data-part="advancing"]')!);
    expect(text(card()!.querySelector('.bar-card__name'))).toBe('Classification');
    expect(text(card()!.querySelector('.bar-card__sub'))).toBe('Assessment 2 · 4 children');
    expect(Array.from(card()!.querySelectorAll('.bar-card__cols span')).map(text)).toEqual([
      'A1',
      'A2',
    ]);
    // Levels are marked by their colour only: no numbers.
    expect(lines()).toEqual([
      ['', 'Beginning', '2', '→', '1'],
      ['', 'Progressing', '1', '→', '0'],
      ['', 'Advancing', '0', '→', '2'],
      ['', 'School Ready', '0', '→', '0'],
      ['', 'Not assessed', '1', '→', '1'],
    ]);
    expect(text(card()!.querySelector('.is-focus .bar-card__label'))).toBe('Advancing');
  });

  it('brings out the level pointed at in every bar of the row, with its counts', async () => {
    const root = await render();
    await openDomain(root);
    const bars = Array.from(root.querySelectorAll('.skill .bar'));
    await point(bars[1].querySelector('[data-part="beginning"]')!);
    expect(bars.map((bar) => text(bar.querySelector('.bar__value')))).toEqual(['2', '1']);
    expect(
      bars.map((bar) =>
        Array.from(bar.querySelectorAll('.bar__part.is-faded')).map((p) =>
          p.getAttribute('data-part'),
        ),
      ),
    ).toEqual([
      ['progressing', 'none'],
      ['advancing', 'none'],
    ]);
    expect(bars.map((bar) => bar.classList.contains('is-active'))).toEqual([false, true]);
  });

  it('closes a moment after the pointer leaves the bars', async () => {
    const root = await render();
    await openDomain(root);
    const bar = root.querySelector('.skill .bar')!;
    await point(bar.querySelector('[data-part]')!);
    expect(card()).not.toBeNull();
    bar.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
    await new Promise((resolve) => setTimeout(resolve, 200));
    await fixture.whenStable();
    expect(card()).toBeNull();
    expect(root.querySelector('.bar__value')).toBeNull();
  });

  it('opens on a tap, not when a finger passes over, and closes on a tap elsewhere', async () => {
    const root = await render();
    await openDomain(root);
    const part = root.querySelector<HTMLElement>('.skill .bar [data-part="beginning"]')!;
    await point(part, 'touch');
    expect(card()).toBeNull();

    part.click();
    await fixture.whenStable();
    expect(text(card()!.querySelector('.bar-card__sub'))).toBe('Assessment 1 · 4 children');
    // Nothing before the first assessment: just the counts.
    expect(card()!.querySelector('.bar-card__cols')).toBeNull();
    expect(lines()[0]).toEqual(['', 'Beginning', '2']);

    document.body.click();
    await fixture.whenStable();
    expect(card()).toBeNull();
  });

  it("gives screen readers each bar's numbers", async () => {
    const root = await render();
    await openDomain(root);
    expect(root.querySelector('.skill .bar')!.getAttribute('aria-label')).toBe(
      'Assessment 1: Beginning 2, Progressing 1, Advancing 0, School Ready 0, Not assessed 1',
    );
    // The card repeats them for sight only.
    await point(root.querySelector('.skill .bar [data-part]')!);
    expect(card()!.getAttribute('aria-hidden')).toBe('true');
  });
});
