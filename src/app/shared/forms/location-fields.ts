import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';

import type { LocationCascade, LocationControls } from './location-cascade';
import { type FieldOption, SelectField } from './select-field';

/** The location selects, down to `levels` deep (1 = country … 5 = sector). */
@Component({
  selector: 'app-location-fields',
  imports: [ReactiveFormsModule, MatButtonModule, MatIconModule, TranslocoPipe, SelectField],
  template: `
    @if (cascade().error(); as error) {
      <div class="error" role="alert">
        <span>{{ 'location.loadFailed' | transloco }} {{ error.messageKey | transloco }}</span>
        <button mat-button type="button" (click)="cascade().reload()">
          <mat-icon svgIcon="refresh" aria-hidden="true" />
          {{ 'common.retry' | transloco }}
        </button>
      </div>
    }
    <div class="form-grid">
      <app-select-field
        [formControl]="controls().country_id"
        [label]="'location.country' | transloco"
        [options]="countries()"
        [hint]="cascade().isLoading('countries') ? ('common.loading' | transloco) : null"
      />

      @if (levels() >= 2) {
        <app-select-field
          [formControl]="controls().state_id"
          [label]="'location.state' | transloco"
          [options]="states()"
          [hint]="
            cascade().isLoading('states')
              ? ('common.loading' | transloco)
              : !controls().country_id.value
                ? ('location.chooseCountryFirst' | transloco)
                : null
          "
        />
      }

      @if (levels() >= 3) {
        <app-select-field
          [formControl]="controls().district_id"
          [label]="'location.district' | transloco"
          [options]="districts()"
          [hint]="
            cascade().isLoading('districts')
              ? ('common.loading' | transloco)
              : !controls().state_id.value
                ? ('location.chooseStateFirst' | transloco)
                : null
          "
        />
      }

      @if (levels() >= 4) {
        <app-select-field
          [formControl]="controls().project"
          [label]="'location.project' | transloco"
          [options]="projects()"
          [hint]="
            cascade().isLoading('projects')
              ? ('common.loading' | transloco)
              : !controls().district_id.value
                ? ('location.chooseDistrictFirst' | transloco)
                : null
          "
        />
      }

      @if (levels() >= 5) {
        <app-select-field
          [formControl]="controls().sector"
          [label]="'location.sector' | transloco"
          [options]="sectors()"
          [hint]="
            cascade().isLoading('sectors')
              ? ('common.loading' | transloco)
              : !controls().project.value
                ? ('location.chooseProjectFirst' | transloco)
                : null
          "
        />
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .error {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      margin-bottom: var(--space-3);
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius-md);
      background: var(--color-danger-soft);
      color: #7f1d1d;
      font-size: var(--text-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LocationFields {
  readonly controls = input.required<LocationControls>();
  readonly cascade = input.required<LocationCascade>();
  readonly levels = input(5);

  protected readonly countries = computed(() => byId(this.cascade().countries()));
  protected readonly states = computed(() => byId(this.cascade().states()));
  protected readonly districts = computed(() => byId(this.cascade().districts()));
  protected readonly projects = computed(() => byName(this.cascade().projects()));
  protected readonly sectors = computed(() => byName(this.cascade().sectors()));
}

function byId(items: readonly { id: number; name: string }[]): FieldOption<number>[] {
  return items.map((item) => ({ value: item.id, label: item.name }));
}

function byName(items: readonly string[]): FieldOption<string>[] {
  return items.map((item) => ({ value: item, label: item }));
}
