import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

import { AccessService } from '@core/auth/access';
import type { ApiCenter } from '@core/models/center';
import { CenterPicker } from '@shared/ui/center-picker';
import { PageHeader } from '@shared/ui/page-header';
import { StateMessage } from '@shared/ui/state-message';

import { ReadyCentreView } from './ready/centre-view';

/** /dashboard: the worker's own centre; administrators choose a centre first. */
@Component({
  selector: 'app-dashboard-page',
  imports: [
    MatButtonModule,
    MatIconModule,
    TranslocoPipe,
    CenterPicker,
    PageHeader,
    StateMessage,
    ReadyCentreView,
  ],
  template: `
    <div class="page">
      @if (isWorker()) {
        @if (ownCenterId(); as id) {
          <app-ready-centre [centreId]="id" mode="worker" [child]="child()" />
        } @else {
          <app-page-header>
            <span pageTitle>{{ 'dashboard.title' | transloco }}</span>
          </app-page-header>
          <app-state-message
            icon="center"
            tone="error"
            [title]="'assessment.noCenterTitle' | transloco"
            [message]="'assessment.noCenterMessage' | transloco"
          />
        }
      } @else if (picked(); as center) {
        <app-ready-centre
          [centreId]="center.id"
          mode="worker"
          [fallbackName]="center.name"
          [child]="child()"
        >
          <button headerActions mat-button type="button" (click)="pick(null)">
            <mat-icon svgIcon="center" aria-hidden="true" />
            {{ 'common.changeCenter' | transloco }}
          </button>
        </app-ready-centre>
      } @else {
        <app-page-header>
          <span pageTitle>{{ 'dashboard.title' | transloco }}</span>
        </app-page-header>
        <app-center-picker intro="dashboard.pickCenterIntro" (picked)="pick($event)" />
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPage {
  private readonly access = inject(AccessService);
  private readonly router = inject(Router);

  /** Query parameter: the child whose page is open. */
  readonly child = input<string>();

  protected readonly isWorker = this.access.worksInOwnCenter;
  protected readonly ownCenterId = this.access.ownCenterId;
  protected readonly picked = signal<ApiCenter | null>(null);

  /** Another centre: no child of the previous one stays open. */
  protected pick(center: ApiCenter | null): void {
    this.picked.set(center);
    void this.router.navigate([], { queryParams: { child: null }, replaceUrl: true });
  }
}
