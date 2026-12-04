import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTransloco } from '@jsverse/transloco';

import { SLIDE_PEEK, Slider, slideLayout } from './slider';

describe('slideLayout', () => {
  it('puts side by side as many items as fit, sharing the width', () => {
    // 3 × 150 + 2 × 8 = 466 fits in 500; a fourth would not.
    expect(slideLayout(500, 3, 150, 0, 8)).toEqual({ perView: 3, overflows: false, size: 161 });
  });

  it('leaves room for a glimpse of the next item when they do not all fit', () => {
    expect(slideLayout(328, 4, 150, 0, 8)).toEqual({
      perView: 2,
      overflows: true,
      size: Math.floor((328 - 2 * 8 - SLIDE_PEEK) / 2),
    });
  });

  it('shows one at a time when even one is wider than the row', () => {
    expect(slideLayout(286, 2, 280, 460, 16)).toEqual({
      perView: 1,
      overflows: true,
      size: Math.floor(286 - 16 - SLIDE_PEEK),
    });
  });

  it('keeps items no wider than the most they may be', () => {
    expect(slideLayout(1086, 2, 280, 460, 16)).toEqual({ perView: 3, overflows: false, size: 460 });
  });

  it('scrolls nothing before the row is laid out', () => {
    expect(slideLayout(0, 5, 150, 0, 8)).toEqual({ perView: 5, overflows: false, size: 0 });
  });
});

@Component({
  imports: [Slider],
  template: `
    <app-slider [items]="items()" label="Numbers">
      <ng-template let-item let-i="index">
        <span class="item">{{ item }}-{{ i }}</span>
      </ng-template>
    </app-slider>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly items = signal(['a', 'b', 'c']);
}

describe('Slider', () => {
  it('draws each item from the template, in a labelled list', async () => {
    TestBed.configureTestingModule({
      providers: [provideTransloco({ config: { availableLangs: ['en'], defaultLang: 'en' } })],
    });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    const list = root.querySelector('ul.track')!;
    expect(list.getAttribute('aria-label')).toBe('Numbers');
    expect(Array.from(list.querySelectorAll('li .item')).map((el) => el.textContent)).toEqual([
      'a-0',
      'b-1',
      'c-2',
    ]);
    // Not laid out (no width here): one plain row, without arrows.
    expect(root.querySelector('.controls')).toBeNull();

    fixture.componentInstance.items.set(['a', 'b', 'c', 'd']);
    await fixture.whenStable();
    expect(list.querySelectorAll('li').length).toBe(4);
  });
});
