import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

import { domainColors } from '@core/catalog/framework';
import { competencyThumbnail } from '@core/catalog/media';
import type { Competency, Domain } from '@core/models/competency';

/** A competency's picture on its domain's tint, so skills can be recognised without reading. */
@Component({
  selector: 'app-skill-thumb',
  imports: [MatIconModule],
  template: `
    <span
      class="thumb"
      [style.background]="tint()"
      [style.width.px]="size()"
      [style.height.px]="size()"
    >
      @if (src(); as src) {
        <img [src]="src" [width]="size()" [height]="size()" alt="" loading="lazy" />
      } @else {
        <mat-icon svgIcon="domains" aria-hidden="true" />
      }
    </span>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }
    .thumb {
      display: grid;
      place-items: center;
      overflow: hidden;
      border-radius: var(--radius-sm);

      img {
        width: 100%;
        height: 100%;
        object-fit: contain;
      }
      mat-icon {
        color: var(--color-text-muted);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SkillThumb {
  readonly competency = input.required<Competency>();
  readonly domain = input.required<Domain>();
  readonly size = input(40);

  protected readonly src = computed(() => competencyThumbnail(this.competency().slug));
  protected readonly tint = computed(() => domainColors(this.domain().slug).tint);
}
