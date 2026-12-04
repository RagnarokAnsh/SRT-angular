import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
  TemplateRef,
  afterNextRender,
  computed,
  contentChild,
  inject,
  input,
  numberAttribute,
  signal,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';

/** How much of the next item shows at the edge while there are more to swipe to (px). */
export const SLIDE_PEEK = 28;

/** Up to this many items get a dot each; more get a count ("4–5 of 12"). */
const MAX_DOTS = 10;

export interface SlideLayout {
  /** How many items show side by side. */
  perView: number;
  /** More items than fit: the row scrolls. */
  overflows: boolean;
  /** Each item's width (px). */
  size: number;
}

/**
 * How a row `width` px wide lays out `count` items: as many side by side as fit at
 * `minItemWidth` (at least one), sharing the width but no wider than `maxItemWidth` (0: no
 * limit). When some don't fit, the ones shown leave room for a glimpse of the next. Before
 * the row is laid out (width 0) nothing scrolls.
 */
export function slideLayout(
  width: number,
  count: number,
  minItemWidth: number,
  maxItemWidth: number,
  gap: number,
): SlideLayout {
  if (width <= 0) return { perView: Math.max(1, count), overflows: false, size: 0 };
  const perView = Math.max(1, Math.floor((width + gap) / (minItemWidth + gap)));
  const overflows = count > perView;
  const shown = Math.max(1, Math.min(count, perView));
  const share = overflows
    ? (width - shown * gap - SLIDE_PEEK) / shown
    : (width - (shown - 1) * gap) / shown;
  const size = Math.max(0, Math.floor(maxItemWidth > 0 ? Math.min(share, maxItemWidth) : share));
  return { perView, overflows, size };
}

/**
 * A row of items (videos, cards) that stays one row however many there are: as many side by
 * side as fit, the rest a swipe (or an arrow) away, with a glimpse of the next one at the edge
 * and a dot per item. When everything fits it is a plain row, centred, without arrows. The
 * items come from a template:
 *
 *   <app-slider [items]="videos" [label]="title">
 *     <ng-template let-video let-i="index">…</ng-template>
 *   </app-slider>
 */
@Component({
  selector: 'app-slider',
  imports: [NgTemplateOutlet, MatButtonModule, MatIconModule, TranslocoPipe],
  template: `
    <!-- Focusable while it scrolls, so the arrow keys move it too. -->
    <ul
      #track
      class="track"
      [attr.aria-label]="label() || null"
      [attr.tabindex]="layout().overflows ? 0 : null"
      (scroll)="onScroll()"
    >
      @for (item of items(); track $index) {
        <li class="slide">
          <ng-container
            *ngTemplateOutlet="template(); context: { $implicit: item, index: $index }"
          />
        </li>
      }
    </ul>
    @if (layout().overflows) {
      @let position =
        first() === last()
          ? ('common.slider.one' | transloco: { n: first() + 1, total: items().length })
          : ('common.slider.range'
            | transloco: { from: first() + 1, to: last() + 1, total: items().length });
      <div class="controls">
        <button
          mat-icon-button
          type="button"
          class="arrow"
          [disabled]="atStart()"
          [attr.aria-label]="'common.slider.previous' | transloco"
          (click)="page(-1)"
        >
          <mat-icon svgIcon="chevron-left" aria-hidden="true" />
        </button>
        @if (items().length <= maxDots) {
          <span class="dots" aria-hidden="true">
            @for (item of items(); track $index) {
              <span class="dot" [class.is-on]="$index >= first() && $index <= last()"></span>
            }
          </span>
        } @else {
          <span class="count" aria-hidden="true">{{ position }}</span>
        }
        <button
          mat-icon-button
          type="button"
          class="arrow"
          [disabled]="atEnd()"
          [attr.aria-label]="'common.slider.next' | transloco"
          (click)="page(1)"
        >
          <mat-icon svgIcon="chevron-right" aria-hidden="true" />
        </button>
      </div>
      <p class="visually-hidden" aria-live="polite">{{ position }}</p>
    }
  `,
  styles: `
    :host {
      --slide-edge: 4px;

      display: block;
      min-width: 0;
    }
    // The items in one row that scrolls sideways (a swipe on phones). Until the row is
    // measured they share its width. The padding keeps focus rings and card shadows clear of
    // the edge that clips them; the negative margin keeps the items in line with the content
    // around the row. Positioned, so whatever the items place absolutely scrolls and clips
    // with them.
    .track {
      position: relative;
      display: grid;
      grid-auto-columns: var(--slide-width, minmax(0, 1fr));
      grid-auto-flow: column;
      gap: var(--slide-gap);
      margin: calc(var(--slide-edge) * -1);
      padding: var(--slide-edge);
      overflow-x: auto;
      overscroll-behavior-x: contain;
      scroll-padding-inline: var(--slide-edge);
      scrollbar-width: none;
      list-style: none;

      &::-webkit-scrollbar {
        display: none;
      }
    }
    // A few items that all fit: centred, at their own width.
    :host(:not(.is-overflowing)) .track {
      justify-content: center;
    }
    // Scrolling stops at an item.
    :host(.is-overflowing) .track {
      scroll-snap-type: x mandatory;
    }
    // Each item fills its slide (a replaced element, like a video, needs width: 100%).
    .slide {
      display: grid;
      min-width: 0;
      scroll-snap-align: start;
    }
    .controls {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--space-2);
      margin-top: var(--space-2);
    }
    .arrow {
      color: var(--color-text-strong);
    }
    .dots {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 6px;
    }
    // The items in view are dark; the others light.
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--color-border);
      transition: background-color 0.2s;

      &.is-on {
        background: var(--color-primary-strong);
      }
    }
    .count {
      color: var(--color-text-muted);
      font-size: var(--text-sm);
      font-variant-numeric: tabular-nums;
      font-weight: 600;
    }
  `,
  host: {
    '[class.is-overflowing]': 'layout().overflows',
    '[style.--slide-width]': 'width() ? layout().size + "px" : null',
    '[style.--slide-gap]': 'gap() + "px"',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Slider {
  readonly items = input.required<readonly unknown[]>();
  /** What the row holds, for screen readers. */
  readonly label = input('');
  /** Fewer items show side by side rather than narrower than this (px). */
  readonly minItemWidth = input(240, { transform: numberAttribute });
  /** Items never get wider than this (px); 0: they share the whole width. */
  readonly maxItemWidth = input(0, { transform: numberAttribute });
  readonly gap = input(12, { transform: numberAttribute });

  protected readonly template = contentChild.required(TemplateRef);
  private readonly track = viewChild.required<ElementRef<HTMLElement>>('track');

  /** The row's width, inside its padding; 0 until it is laid out. */
  protected readonly width = signal(0);
  /** How far the row is scrolled (px). */
  private readonly scrolled = signal(0);

  protected readonly layout = computed(() =>
    slideLayout(
      this.width(),
      this.items().length,
      this.minItemWidth(),
      this.maxItemWidth(),
      this.gap(),
    ),
  );
  /** How far the row can scroll: the items and their gaps, less what is in view. */
  private readonly scrollable = computed(() => {
    const count = this.items().length;
    const content = count * this.layout().size + Math.max(0, count - 1) * this.gap();
    return Math.max(0, content - this.width());
  });
  protected readonly atStart = computed(() => this.scrolled() <= 1);
  protected readonly atEnd = computed(() => this.scrolled() >= this.scrollable() - 1);
  /** The first item in view (at the end: the last ones). */
  protected readonly first = computed(() => {
    const last = Math.max(0, this.items().length - this.layout().perView);
    if (this.atEnd()) return last;
    const step = Math.max(1, this.layout().size + this.gap());
    return Math.min(last, Math.round(this.scrolled() / step));
  });
  /** The last item in view. */
  protected readonly last = computed(
    () => Math.min(this.first() + this.layout().perView, this.items().length) - 1,
  );
  protected readonly maxDots = MAX_DOTS;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const track = this.track().nativeElement;
      // Measured now, not only when the observer first reports (it waits for a frame).
      const style = getComputedStyle(track);
      this.width.set(
        track.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) || 0,
      );
      // Without ResizeObserver (old browsers, unit tests) the row keeps that first layout.
      const Observer = track.ownerDocument.defaultView?.ResizeObserver;
      if (!Observer) return;
      const observer = new Observer(([entry]) => this.width.set(entry.contentRect.width));
      observer.observe(track);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  /** Also fires when the browser moves the row itself (to keep an item in view on a resize). */
  protected onScroll(): void {
    this.scrolled.set(this.track().nativeElement.scrollLeft);
  }

  /** The next (or previous) items: as many as are in view. */
  protected page(direction: 1 | -1): void {
    const track = this.track().nativeElement;
    const slides = [...track.children].filter((slide) => slide instanceof HTMLElement);
    const index = this.first() + direction * this.layout().perView;
    const target = slides[Math.min(Math.max(index, 0), slides.length - 1)];
    if (!target) return;
    const reduce = track.ownerDocument.defaultView?.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    track.scrollTo({
      left: target.offsetLeft - slides[0].offsetLeft,
      behavior: reduce ? 'auto' : 'smooth',
    });
  }
}
