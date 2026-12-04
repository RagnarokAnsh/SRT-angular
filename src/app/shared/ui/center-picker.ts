import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { AccessService } from '@core/auth/access';
import type { ApiCenter } from '@core/models/center';
import { type FieldOption, SelectField } from '@shared/forms/select-field';
import { createLoader } from '@shared/loader';

import { ErrorState } from './error-state';

/** Lets users without a centre of their own choose one of the centres they may see. */
@Component({
  selector: 'app-center-picker',
  imports: [TranslocoPipe, ErrorState, SelectField],
  template: `
    <div class="picker surface-card">
      <p>{{ intro() | transloco }}</p>
      @if (centers.error(); as error) {
        <app-error-state [error]="error" (retry)="centers.reload()" />
      } @else if (centers.data()?.length === 0) {
        <p class="none">{{ 'common.noCenters' | transloco }}</p>
      } @else {
        <app-select-field
          [label]="'common.center' | transloco"
          [options]="options()"
          [value]="value()"
          [hint]="centers.loading() && !centers.data() ? ('common.loading' | transloco) : null"
          (valueChange)="choose($event)"
        />
      }
    </div>
  `,
  styles: `
    .none {
      color: var(--color-text-muted);
    }
    .picker {
      max-width: 520px;
      margin-bottom: var(--space-5);
      padding: var(--space-5);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CenterPicker {
  readonly intro = input('common.pickCenter');
  readonly value = input<number | null>(null);
  readonly picked = output<ApiCenter>();

  private readonly access = inject(AccessService);
  protected readonly centers = createLoader(() => this.access.visibleCenters());
  protected readonly options = computed<FieldOption<number>[]>(() =>
    (this.centers.data() ?? []).map((center) => ({
      value: center.id,
      label: `${center.name} (${center.code})`,
    })),
  );

  protected choose(id: number | null): void {
    const center = this.centers.data()?.find((c) => c.id === id);
    if (center) this.picked.emit(center);
  }
}
