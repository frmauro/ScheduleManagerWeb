import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { combineLatest, filter, finalize, map, startWith, Subject, switchMap } from 'rxjs';
import { AdminApi } from '../../core/api/admin.api';
import { SessionStore } from '../../core/auth/session.store';
import { isApiError } from '../../core/errors/api-error';
import { resolveErrorMessage } from '../../core/errors/error-messages';
import { DialogService } from '../../core/feedback/dialog.service';
import { ToastService } from '../../core/feedback/toast.service';
import { ADMIN_MESSAGES } from '../../core/i18n/admin.messages';
import type { Page, UserSummary } from '../../core/models/api-models';
import { ROLE_VALUES, type Role } from '../../core/models/enums';
import { ROLE_LABELS } from '../../core/models/labels';
import {
  PAGE_FIELDS,
  parseListQuery,
  serializeListQuery,
  type ParsedQuery,
  type QueryShape,
} from '../../shared/state/list-query';
import { LOADING, toRemoteState, type RemoteState } from '../../shared/state/remote-state';
import { browserTimeZone, formatInZone } from '../../shared/time/zoned-time';
import { ButtonDirective } from '../../shared/ui/button.directive';
import { FormErrorSummaryComponent } from '../../shared/ui/form-error-summary.component';
import { PaginationComponent } from '../../shared/ui/pagination.component';
import { RemoteReadyDirective, RemoteViewComponent } from '../../shared/ui/remote-view.component';

const ACTIVE_FILTER = ['sim', 'nao'] as const;

export const USERS_QUERY_SHAPE = {
  q: { kind: 'string' },
  perfil: { kind: 'enum', values: ROLE_VALUES },
  ativo: { kind: 'enum', values: ACTIVE_FILTER },
  ...PAGE_FIELDS,
} as const satisfies QueryShape;

type UsersQuery = ParsedQuery<typeof USERS_QUERY_SHAPE>;

/**
 * Usuários (`/admin/usuarios?q=&perfil=&ativo=&pagina=`, FR-050, FR-051): filtros na URL,
 * ativar/desativar com confirmação que explica as consequências por perfil; a própria conta
 * do Admin não pode ser desativada.
 */
@Component({
  selector: 'sm-admin-users-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    ButtonDirective,
    FormErrorSummaryComponent,
    PaginationComponent,
    RemoteReadyDirective,
    RemoteViewComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto max-w-6xl px-4 py-8">
      <h1>{{ text.title }}</h1>

      <form
        class="mt-6 flex flex-wrap items-end gap-3"
        [formGroup]="filters"
        [attr.aria-label]="text.filtersLabel"
        (ngSubmit)="applyFilters()"
      >
        <div>
          <label class="sm-label" for="sm-users-q">{{ text.q }}</label>
          <input id="sm-users-q" class="sm-input w-64" type="search" formControlName="q" />
        </div>
        <div>
          <label class="sm-label" for="sm-users-role">{{ text.role }}</label>
          <select id="sm-users-role" class="sm-select w-auto" formControlName="perfil">
            <option value="">{{ text.allRoles }}</option>
            @for (role of roles; track role) {
              <option [value]="role">{{ roleLabels[role] }}</option>
            }
          </select>
        </div>
        <div>
          <label class="sm-label" for="sm-users-active">{{ text.status }}</label>
          <select id="sm-users-active" class="sm-select w-auto" formControlName="ativo">
            <option value="">{{ text.allStatuses }}</option>
            <option value="sim">{{ text.active }}</option>
            <option value="nao">{{ text.inactive }}</option>
          </select>
        </div>
        <button type="submit" smButton="secondary">{{ text.filter }}</button>
      </form>

      @if (actionError(); as message) {
        <div class="mt-4"><sm-form-error-summary [messages]="[message]" title="" /></div>
      }

      <div class="mt-4">
        <sm-remote-view
          [state]="state()"
          [emptyTitle]="text.emptyTitle"
          [emptyDescription]="text.emptyDescription"
          (retry)="reload()"
        >
          <ng-template [smRemoteReady]="state()" let-page>
            <div class="overflow-x-auto">
              <table class="w-full border-collapse text-left text-sm">
                <caption class="sr-only">
                  {{
                    text.tableCaption
                  }}
                </caption>
                <thead>
                  <tr class="border-b border-gray-200">
                    <th scope="col" class="p-2">{{ text.columns.name }}</th>
                    <th scope="col" class="p-2">{{ text.columns.email }}</th>
                    <th scope="col" class="p-2">{{ text.columns.role }}</th>
                    <th scope="col" class="p-2">{{ text.columns.status }}</th>
                    <th scope="col" class="p-2">{{ text.columns.createdAt }}</th>
                    <th scope="col" class="p-2">{{ text.columns.actions }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (user of page.items; track user.id) {
                    <tr class="border-b border-gray-100" data-testid="user-row">
                      <th scope="row" class="p-2 font-medium">
                        {{ user.name }}
                        @if (isSelf(user)) {
                          <span class="text-gray-700">{{ text.you }}</span>
                        }
                      </th>
                      <td class="p-2">{{ user.email }}</td>
                      <td class="p-2">{{ roleLabels[user.role] }}</td>
                      <td class="p-2" data-testid="user-status">
                        {{ user.isActive ? text.active : text.inactive }}
                      </td>
                      <td class="p-2">{{ date(user.createdAt) }}</td>
                      <td class="p-2">
                        @if (isSelf(user)) {
                          <button
                            type="button"
                            smButton="secondary"
                            [disabled]="true"
                            [attr.aria-describedby]="'sm-self-hint-' + user.id"
                          >
                            {{ text.deactivate }}
                          </button>
                          <p [id]="'sm-self-hint-' + user.id" class="sm-hint">
                            {{ text.selfHint }}
                          </p>
                        } @else {
                          <button
                            type="button"
                            [smButton]="user.isActive ? 'danger' : 'secondary'"
                            [loading]="busyId() === user.id"
                            [disabled]="busyId() !== null"
                            [attr.aria-label]="
                              user.isActive
                                ? text.deactivateLabel(user.name)
                                : text.activateLabel(user.name)
                            "
                            (click)="toggle(user)"
                          >
                            {{ user.isActive ? text.deactivate : text.activate }}
                          </button>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <div class="mt-4">
              <sm-pagination
                [meta]="page"
                (pageChange)="goToPage($event)"
                (pageSizeChange)="setPageSize($event)"
              />
            </div>
          </ng-template>
        </sm-remote-view>
      </div>
    </section>
  `,
})
export class UsersPageComponent {
  private readonly api = inject(AdminApi);
  private readonly session = inject(SessionStore);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly reload$ = new Subject<void>();
  private readonly zone = browserTimeZone();

  protected readonly text = ADMIN_MESSAGES.users;
  protected readonly roles = ROLE_VALUES;
  protected readonly roleLabels = ROLE_LABELS;
  protected readonly busyId = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);

  protected readonly filters = new FormGroup({
    q: new FormControl('', { nonNullable: true }),
    perfil: new FormControl<Role | ''>('', { nonNullable: true }),
    ativo: new FormControl<'sim' | 'nao' | ''>('', { nonNullable: true }),
  });

  private readonly query$ = this.route.queryParamMap.pipe(
    map((params) => parseListQuery(params, USERS_QUERY_SHAPE)),
  );
  protected readonly query = toSignal(this.query$, { requireSync: true });
  private readonly selfId = computed(() => this.session.user()?.id ?? null);

  protected readonly state = toSignal(
    combineLatest([this.query$, this.reload$.pipe(startWith(undefined))]).pipe(
      switchMap(([q]) =>
        toRemoteState(
          this.api.listUsers({
            q: q.q,
            role: q.perfil,
            isActive: q.ativo === undefined ? undefined : q.ativo === 'sim',
            page: q.pagina,
            pageSize: q.itens,
          }),
        ),
      ),
    ),
    { initialValue: LOADING as RemoteState<Page<UserSummary>> },
  );

  constructor() {
    effect(() => {
      const q = this.query();
      this.filters.setValue(
        { q: q.q ?? '', perfil: q.perfil ?? '', ativo: q.ativo ?? '' },
        { emitEvent: false },
      );
    });
  }

  protected isSelf(user: UserSummary): boolean {
    return user.id === this.selfId();
  }

  protected date(instant: string): string {
    return formatInZone(instant, this.zone, 'date');
  }

  /** Confirmação com as consequências por perfil (FR-051); a API decide no fim. */
  protected toggle(user: UserSummary): void {
    const activate = !user.isActive;
    const consequences = activate
      ? this.text.consequences.activate
      : this.text.consequences.deactivate;
    this.actionError.set(null);
    this.dialogs
      .confirm({
        title: activate
          ? this.text.confirmActivateTitle(user.name)
          : this.text.confirmDeactivateTitle(user.name),
        message: consequences[user.role],
        confirmLabel: activate ? this.text.activate : this.text.deactivate,
        tone: activate ? 'primary' : 'danger',
      })
      .pipe(filter(Boolean))
      .subscribe(() => {
        this.busyId.set(user.id);
        this.api
          .setUserStatus(user.id, activate)
          .pipe(finalize(() => this.busyId.set(null)))
          .subscribe({
            next: () => {
              this.toast.success(
                activate ? this.text.activated(user.name) : this.text.deactivated(user.name),
              );
              this.reload();
            },
            error: (error: unknown) => {
              if (isApiError(error)) {
                this.actionError.set(resolveErrorMessage(error));
              }
            },
          });
      });
  }

  protected applyFilters(): void {
    const v = this.filters.getRawValue();
    this.navigate({
      ...this.query(),
      q: v.q.trim() || undefined,
      perfil: v.perfil || undefined,
      ativo: v.ativo || undefined,
      pagina: 1,
    });
  }

  protected goToPage(page: number): void {
    this.navigate({ ...this.query(), pagina: page });
  }

  protected setPageSize(size: number): void {
    this.navigate({ ...this.query(), itens: size, pagina: 1 });
  }

  protected reload(): void {
    this.reload$.next();
  }

  private navigate(query: UsersQuery): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: serializeListQuery(query, USERS_QUERY_SHAPE),
      queryParamsHandling: 'merge',
    });
  }
}
