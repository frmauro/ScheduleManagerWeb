import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest, map, of, startWith, Subject, switchMap } from 'rxjs';
import { AdminApi } from '../../core/api/admin.api';
import { APP_PATHS } from '../../core/config/app-paths';
import { isUuid } from '../../core/domain/uuid';
import { ADMIN_MESSAGES } from '../../core/i18n/admin.messages';
import type { Notification, Page } from '../../core/models/api-models';
import { NOTIFICATION_STATUS_VALUES, type NotificationStatus } from '../../core/models/enums';
import { NOTIFICATION_STATUS_LABELS, NOTIFICATION_TYPE_LABELS } from '../../core/models/labels';
import {
  PAGE_FIELDS,
  parseListQuery,
  serializeListQuery,
  type ParsedQuery,
  type QueryShape,
} from '../../shared/state/list-query';
import { IDLE, LOADING, toRemoteState, type RemoteState } from '../../shared/state/remote-state';
import { browserTimeZone, formatInZone } from '../../shared/time/zoned-time';
import { ButtonDirective } from '../../shared/ui/button.directive';
import { PaginationComponent } from '../../shared/ui/pagination.component';
import { RemoteReadyDirective, RemoteViewComponent } from '../../shared/ui/remote-view.component';

export const AUDIT_QUERY_SHAPE = {
  status: { kind: 'enum', values: NOTIFICATION_STATUS_VALUES },
  agendamento: { kind: 'string' },
  ...PAGE_FIELDS,
} as const satisfies QueryShape;

type AuditQuery = ParsedQuery<typeof AUDIT_QUERY_SHAPE>;

/**
 * Auditoria de notificações (`/admin/notificacoes?status=&agendamento=&pagina=`, FR-052):
 * filtros por situação de envio e agendamento, com link para o detalhe do agendamento.
 */
@Component({
  selector: 'sm-notifications-audit-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ButtonDirective,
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
          <label class="sm-label" for="sm-audit-status">{{ text.status }}</label>
          <select id="sm-audit-status" class="sm-select w-auto" formControlName="status">
            <option value="">{{ text.allStatuses }}</option>
            @for (status of statuses; track status) {
              <option [value]="status">{{ statusLabels[status] }}</option>
            }
          </select>
        </div>
        <div>
          <label class="sm-label" for="sm-audit-appointment">{{ text.appointment }}</label>
          <input
            id="sm-audit-appointment"
            class="sm-input w-80"
            formControlName="agendamento"
            [attr.aria-invalid]="idInvalid() ? 'true' : null"
            [attr.aria-describedby]="idInvalid() ? 'sm-audit-id-error' : null"
          />
          @if (idInvalid()) {
            <p id="sm-audit-id-error" class="sm-error">{{ text.invalidId }}</p>
          }
        </div>
        <button type="submit" smButton="secondary">{{ text.filter }}</button>
      </form>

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
                    <th scope="col" class="p-2">{{ text.columns.type }}</th>
                    <th scope="col" class="p-2">{{ text.columns.subject }}</th>
                    <th scope="col" class="p-2">{{ text.columns.status }}</th>
                    <th scope="col" class="p-2">{{ text.columns.attempts }}</th>
                    <th scope="col" class="p-2">{{ text.columns.scheduledFor }}</th>
                    <th scope="col" class="p-2">{{ text.columns.sentAt }}</th>
                    <th scope="col" class="p-2">{{ text.columns.appointment }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (item of page.items; track item.id) {
                    <tr class="border-b border-gray-100" data-testid="audit-row">
                      <td class="p-2">{{ typeLabels[item.type] }}</td>
                      <td class="p-2">{{ item.subject }}</td>
                      <td class="p-2">{{ statusLabels[item.status] }}</td>
                      <td class="p-2">{{ item.attempts ?? '—' }}</td>
                      <td class="p-2">{{ item.scheduledFor ? when(item.scheduledFor) : '—' }}</td>
                      <td class="p-2">{{ item.sentAt ? when(item.sentAt) : text.notSent }}</td>
                      <td class="p-2">
                        <a
                          class="sm-link"
                          [routerLink]="appointmentPath(item.appointmentId)"
                          [attr.aria-label]="text.openAppointmentLabel(item.subject)"
                          >{{ text.openAppointment }}</a
                        >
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
export class NotificationsAuditPageComponent {
  private readonly api = inject(AdminApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly reload$ = new Subject<void>();
  private readonly zone = browserTimeZone();

  protected readonly text = ADMIN_MESSAGES.audit;
  protected readonly statuses = NOTIFICATION_STATUS_VALUES;
  protected readonly statusLabels = NOTIFICATION_STATUS_LABELS;
  protected readonly typeLabels = NOTIFICATION_TYPE_LABELS;

  protected readonly filters = new FormGroup({
    status: new FormControl<NotificationStatus | ''>('', { nonNullable: true }),
    agendamento: new FormControl('', { nonNullable: true }),
  });

  private readonly query$ = this.route.queryParamMap.pipe(
    map((params) => parseListQuery(params, AUDIT_QUERY_SHAPE)),
  );
  protected readonly query = toSignal(this.query$, { requireSync: true });
  protected readonly idInvalid = computed(() => {
    const id = this.query().agendamento;
    return id !== undefined && !isUuid(id);
  });

  protected readonly state = toSignal(
    combineLatest([this.query$, this.reload$.pipe(startWith(undefined))]).pipe(
      switchMap(([q]) =>
        q.agendamento !== undefined && !isUuid(q.agendamento)
          ? of(IDLE as RemoteState<Page<Notification>>)
          : toRemoteState(
              this.api.listNotifications({
                status: q.status,
                appointmentId: q.agendamento,
                page: q.pagina,
                pageSize: q.itens,
              }),
            ),
      ),
    ),
    { initialValue: LOADING as RemoteState<Page<Notification>> },
  );

  constructor() {
    effect(() => {
      const q = this.query();
      this.filters.setValue(
        { status: q.status ?? '', agendamento: q.agendamento ?? '' },
        { emitEvent: false },
      );
    });
  }

  protected when(instant: string): string {
    return formatInZone(instant, this.zone);
  }

  protected appointmentPath(id: string): string {
    return APP_PATHS.admin.appointment(id);
  }

  protected applyFilters(): void {
    const v = this.filters.getRawValue();
    this.navigate({
      ...this.query(),
      status: v.status || undefined,
      agendamento: v.agendamento.trim() || undefined,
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

  private navigate(query: AuditQuery): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: serializeListQuery(query, AUDIT_QUERY_SHAPE),
      queryParamsHandling: 'merge',
    });
  }
}
