import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule } from '@angular/material/paginator';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { filter, switchMap } from 'rxjs';

import { UserApi } from '@core/api/user-api';
import { SessionStore } from '@core/auth/session';
import { ROLE_PRIORITY } from '@core/auth/roles';
import { type RoleName, toRoleName } from '@core/models/role';
import type { ApiUser } from '@core/models/user';
import { NotifyService } from '@core/notify/notify';
import { searchable } from '@core/util/text';
import { type FieldOption, SelectField } from '@shared/forms/select-field';
import { TextField } from '@shared/forms/text-field';
import { initials } from '@shared/initials';
import { createDeletions } from '@shared/deletions';
import { providePaginatorLabels } from '@core/i18n/paginator-intl';
import { createLoader } from '@shared/loader';
import { createPagination } from '@shared/pagination';
import { PluralPipe } from '@shared/pipes/plural-pipe';
import { openConfirm } from '@shared/ui/confirm-dialog';
import { ErrorState } from '@shared/ui/error-state';
import { PageHeader } from '@shared/ui/page-header';
import { Skeleton } from '@shared/ui/skeleton';

/** A user's main role (the API allows several; the highest one counts). */
export function primaryRole(user: ApiUser): RoleName | null {
  const names = (user.roles ?? [])
    .map((r) => toRoleName(r.name))
    .filter((r): r is RoleName => r !== null);
  return ROLE_PRIORITY.find((role) => names.includes(role)) ?? null;
}

/** Where a user works, as one short line. */
export function workplace(user: ApiUser): string {
  if (user.anganwadi?.name) return user.anganwadi.name;
  return [user.sector, user.project, user.district?.name, user.state?.name]
    .filter((part): part is string => !!part && part.trim().length > 0)
    .join(' · ');
}

@Component({
  selector: 'app-user-list-page',
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatPaginatorModule,
    TranslocoPipe,
    PluralPipe,
    ErrorState,
    PageHeader,
    Skeleton,
    TextField,
    SelectField,
  ],
  templateUrl: './user-list-page.html',
  styleUrl: '../admin-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [providePaginatorLabels()],
})
export class UserListPage {
  private readonly api = inject(UserApi);
  private readonly session = inject(SessionStore);
  private readonly notify = inject(NotifyService);
  private readonly dialog = inject(MatDialog);

  protected readonly loader = createLoader(() => this.api.list());
  protected readonly query = signal('');
  protected readonly roleFilter = signal<RoleName | ''>('');
  protected readonly deletions = createDeletions();
  protected readonly roleFilterOptions: FieldOption<RoleName | ''>[] = [
    { value: '', key: 'admin.users.allRoles' },
    ...ROLE_PRIORITY.map((role) => ({ value: role, key: `roles.${role}` })),
  ];
  protected readonly currentUserId = computed(() => this.session.user()?.id ?? null);
  protected readonly initials = initials;

  protected readonly visible = computed(() => {
    const needle = searchable(this.query());
    const role = this.roleFilter();
    return [...(this.loader.data() ?? [])]
      .map((user) => ({ user, role: primaryRole(user), place: workplace(user) }))
      .filter((row) => !role || row.role === role)
      .filter(
        (row) =>
          !needle ||
          [row.user.name, row.user.email, row.place].some((text) =>
            searchable(text).includes(needle),
          ),
      )
      .sort((a, b) => a.user.name.localeCompare(b.user.name));
  });

  /** Users shown a page at a time; a new search or filter starts at page 1. */
  protected readonly pager = createPagination('users', this.visible, () => [
    this.query(),
    this.roleFilter(),
  ]);

  protected remove(user: ApiUser): void {
    openConfirm(this.dialog, {
      titleKey: 'admin.users.deleteTitle',
      messageKey: 'admin.users.deleteMessage',
      params: { name: user.name },
      confirmKey: 'admin.users.delete',
      tone: 'danger',
    })
      .pipe(
        filter(Boolean),
        switchMap(() => this.deletions.delete(user.id, () => this.api.remove(user.id))),
      )
      .subscribe({
        next: (outcome) => {
          this.loader.set((this.loader.data() ?? []).filter((u) => u.id !== user.id));
          this.notify.success(
            outcome === 'gone' ? 'common.alreadyRemoved' : 'admin.users.deleted',
            { name: user.name },
          );
        },
        error: (error: unknown) => this.notify.error(error),
      });
  }
}
