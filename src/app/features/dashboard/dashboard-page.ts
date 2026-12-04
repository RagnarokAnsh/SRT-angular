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

import { CenterDashboard } from './center/center-dashboard';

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
    CenterDashboard,
  ],
  template: `
    <div class="page">
      @if (isWorker()) {
        @if (ownCenterId(); as id) {
          <app-center-dashboard
            [centerId]="id"
            mode="worker"
            [sessions]="sessions()"
            [tab]="tab()"
            [child]="child()"
            [filter]="filter()"
            [show]="show()"
          />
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
        <app-center-dashboard
          [centerId]="center.id"
          mode="worker"
          [fallbackName]="center.name"
          [sessions]="sessions()"
          [tab]="tab()"
          [child]="child()"
          [filter]="filter()"
          [show]="show()"
        >
          <button headerActions mat-button type="button" (click)="pick(null)">
            <mat-icon svgIcon="center" aria-hidden="true" />
            {{ 'common.changeCenter' | transloco }}
          </button>
        </app-center-dashboard>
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

  /** Query parameters (see CenterDashboard). */
  readonly sessions = input<string>();
  readonly tab = input<string>();
  readonly child = input<string>();
  readonly filter = input<string>();
  readonly show = input<string>();

  protected readonly isWorker = this.access.worksInOwnCenter;
  protected readonly ownCenterId = this.access.ownCenterId;
  protected readonly picked = signal<ApiCenter | null>(null);

  /** Another centre: its own sessions and children, so the old choices don't carry over. */
  protected pick(center: ApiCenter | null): void {
    this.picked.set(center);
    void this.router.navigate([], {
      queryParams: { sessions: null, tab: null, child: null, filter: null, show: null },
      replaceUrl: true,
    });
  }
}
