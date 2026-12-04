import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';

import { CatalogText } from '@core/catalog/catalog-text';
import { CompetencyNamePipe } from '@shared/pipes/catalog-pipes';
import { PluralPipe } from '@shared/pipes/plural-pipe';

import type { SkillSupport, SupportReason } from '../model/center-model';
import { Legend, type LegendItem } from '../parts/legend';
import { SkillThumb } from '../parts/skill-thumb';

const REASON_ICON: Record<SupportReason, string> = { down: 'arrow-down', beginning: 'flag' };

/**
 * The skills children need help in, most children first, to plan a group activity: a skill
 * opens to show who (and why).
 */
@Component({
  selector: 'app-skills-tab',
  imports: [MatIconModule, TranslocoPipe, CompetencyNamePipe, PluralPipe, SkillThumb, Legend],
  template: `
    @if (skills().length) {
      <p class="hint">{{ 'dashboard.skills.intro' | transloco }}</p>
      <app-legend class="legend" [items]="legend" />
    }
    <ul class="list">
      @for (skill of skills(); track skill.competency.id) {
        @let open = opened() === skill.competency.id;
        <li>
          <button
            type="button"
            class="row"
            [attr.aria-expanded]="open"
            (click)="opened.set(open ? null : skill.competency.id)"
          >
            <app-skill-thumb [competency]="skill.competency" [domain]="skill.domain" [size]="36" />
            <span class="row__main">
              <span class="row__name">{{ skill.competency | competencyName }}</span>
              <span class="row__domain">{{ catalog.domainShortName(skill.domain) }}</span>
            </span>
            <span class="row__count">
              <mat-icon svgIcon="help" aria-hidden="true" />
              {{ 'dashboard.help.childCount' | plural: skill.children.length }}
            </span>
            <mat-icon
              class="row__chevron"
              [svgIcon]="open ? 'chevron-up' : 'chevron-down'"
              aria-hidden="true"
            />
          </button>
          @if (open) {
            <div class="detail">
              <ul class="names">
                @for (entry of skill.children; track entry.child.id) {
                  <li>
                    <button type="button" class="name" (click)="openChild.emit(entry.child.id)">
                      <span class="reason" [attr.data-reason]="entry.reason">
                        <mat-icon [svgIcon]="icon[entry.reason]" aria-hidden="true" />
                        <span class="visually-hidden"
                          >{{ 'dashboard.help.reason.' + entry.reason | transloco }}:</span
                        >
                      </span>
                      {{ entry.child.name }}
                    </button>
                  </li>
                }
              </ul>
            </div>
          }
        </li>
      } @empty {
        <li class="empty">
          <mat-icon svgIcon="check-circle" aria-hidden="true" />
          {{ 'dashboard.help.empty' | transloco }}
        </li>
      }
    </ul>
  `,
  styles: `
    @use 'mixins' as *;

    :host {
      display: block;
    }
    .hint {
      margin: 0 0 var(--space-1);
      color: var(--color-text-muted);
      font-size: var(--text-xs);
    }
    .legend {
      margin-bottom: var(--space-2);
    }
    .reason {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      color: var(--color-text);
      font-size: var(--text-xs);
      font-weight: 600;

      mat-icon {
        width: 16px;
        height: 16px;
      }
      &[data-reason='down'] mat-icon {
        color: var(--color-danger);
      }
      &[data-reason='beginning'] mat-icon {
        color: var(--chart-level-beginning);
      }
    }
    // A size container: the rows follow its width (and the phone's text size).
    .list {
      @include card;

      container-type: inline-size;
      margin: 0;
      padding: 0;
      overflow: hidden;
      list-style: none;
    }
    .list > li + li {
      border-top: 1px solid var(--color-border);
    }
    .row {
      display: grid;
      grid-template-areas: 'thumb main count chevron';
      grid-template-columns: auto minmax(0, 1fr) auto 20px;
      align-items: center;
      gap: var(--space-2) var(--space-3);
      width: 100%;
      min-height: 56px;
      padding: var(--space-2) var(--space-2) var(--space-2) var(--space-3);
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-align: start;
      cursor: pointer;

      &:hover {
        background: var(--color-surface-muted);
      }
    }
    // A narrow list (the smallest phones, or large text): the count goes under the name, so
    // the name keeps the width.
    @container (max-width: 20rem) {
      .row {
        grid-template-areas:
          'thumb main chevron'
          'thumb count chevron';
        grid-template-columns: auto minmax(0, 1fr) 20px;
      }
    }
    app-skill-thumb {
      grid-area: thumb;
    }
    .row__main {
      display: flex;
      grid-area: main;
      flex-direction: column;
      min-width: 0;
    }
    // A word too long for the line breaks rather than running into the count.
    .row__name {
      color: var(--color-text-strong);
      font-weight: 700;
      line-height: 1.25;
      overflow-wrap: anywhere;
    }
    .row__domain {
      color: var(--color-text-muted);
      font-size: var(--text-xs);
    }
    .row__count {
      display: inline-flex;
      grid-area: count;
      align-items: center;
      gap: 2px;
      color: var(--color-danger);
      font-size: var(--text-sm);
      font-weight: 700;
      white-space: nowrap;

      mat-icon {
        width: 16px;
        height: 16px;
      }
    }
    .row__chevron {
      grid-area: chevron;
      width: 20px;
      height: 20px;
      color: var(--color-text-muted);
    }
    .detail {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      padding: 0 var(--space-3) var(--space-3);
    }
    .names {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .name {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      min-height: 32px;
      padding: 0 10px 0 6px;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-pill);
      background: var(--color-surface-muted);
      color: var(--color-text-strong);
      font: inherit;
      font-size: var(--text-sm);
      cursor: pointer;

      &:hover {
        border-color: var(--color-border-strong);
      }
    }
    .empty {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--space-2);
      padding: var(--space-6) var(--space-4);
      color: var(--color-text-muted);
      text-align: center;

      mat-icon {
        color: var(--color-success);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SkillsTab {
  protected readonly catalog = inject(CatalogText);

  readonly skills = input.required<SkillSupport[]>();
  readonly openChild = output<number>();

  protected readonly opened = signal<number | null>(null);
  protected readonly legend: readonly LegendItem[] = [
    { label: 'dashboard.help.reason.down', icon: REASON_ICON.down, tone: 'danger' },
    {
      label: 'dashboard.help.reason.beginning',
      icon: REASON_ICON.beginning,
      color: 'var(--chart-level-beginning)',
    },
    { label: 'dashboard.legendItems.helpCount', icon: 'help', tone: 'danger' },
  ];
  protected readonly icon = REASON_ICON;
}
