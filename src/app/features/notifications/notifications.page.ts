import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest, map, startWith, Subject, switchMap } from 'rxjs';
import { NotificationsApi } from '../../core/api/notifications.api';
import { SessionStore } from '../../core/auth/session.store';
import { APP_PATHS } from '../../core/config/app-paths';
import { NOTIFICATION_MESSAGES } from '../../core/i18n/notifications.messages';
import type { Instant, Notification, Page } from '../../core/models/api-models';
import {
  NOTIFICATION_TYPE_VALUES,
  type NotificationType,
  type Role,
} from '../../core/models/enums';
import { NOTIFICATION_STATUS_LABELS, NOTIFICATION_TYPE_LABELS } from '../../core/models/labels';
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
import { PaginationComponent } from '../../shared/ui/pagination.component';
import { RemoteReadyDirective, RemoteViewComponent } from '../../shared/ui/remote-view.component';

export const NOTIFICATIONS_QUERY_SHAPE = {
  tipo: { kind: 'enum', values: NOTIFICATION_TYPE_VALUES },
  ...PAGE_FIELDS,
} as const satisfies QueryShape;

type NotificationsQuery = ParsedQuery<typeof NOTIFICATIONS_QUERY_SHAPE>;

/** Detalhe do agendamento na área de cada perfil (FR-049). */
const APPOINTMENT_PATH: Record<Role, (id: string) => string> = {
  Customer: APP_PATHS.customer.appointment,
  Provider: APP_PATHS.providerArea.appointment,
  Admin: APP_PATHS.admin.appointment,
};

/**
 * Caixa de notificações (`?tipo=&pagina=`, FR-049), a mesma página nas 3 áreas: da mais recente
 * para a mais antiga, com assunto, conteúdo em **texto puro** (nunca `innerHTML`), tipo,
 * situação de envio, tentativas, datas e link para o agendamento.
 */
@Component({
  selector: 'sm-notifications-page',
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
    <section class="mx-auto max-w-3xl px-4 py-8">
      <h1>{{ text.title }}</h1>
      <p class="mt-2 text-gray-700">{{ text.intro }}</p>

      <form
        class="mt-6 flex flex-wrap items-end gap-3"
        [attr.aria-label]="text.filtersLabel"
        (submit)="applyFilter($event)"
      >
        <div>
          <label class="sm-label" for="sm-notifications-type">{{ text.type }}</label>
          <select id="sm-notifications-type" class="sm-select w-auto" [formControl]="type">
            <option value="">{{ text.allTypes }}</option>
            @for (value of types; track value) {
              <option [value]="value">{{ typeLabels[value] }}</option>
            }
          </select>
        </div>
        <button type="submit" smButton="secondary">{{ text.filter }}</button>
      </form>

      <div class="mt-4">
        <sm-remote-view
          [state]="state()"
          [emptyTitle]="text.emptyTitle"
          [emptyDescription]="emptyDescription()"
          (retry)="reload()"
        >
          <ng-template [smRemoteReady]="state()" let-page>
            <ul class="flex flex-col gap-3" [attr.aria-label]="text.listLabel">
              @for (item of sorted(page.items); track item.id) {
                <li class="sm-card flex flex-col gap-2" data-testid="notification">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h2 class="text-base font-semibold">{{ item.subject }}</h2>
                    <span
                      class="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold"
                      data-testid="notification-type"
                      >{{ typeLabels[item.type] }}</span
                    >
                  </div>
                  @if (item.body) {
                    <p class="whitespace-pre-line text-sm text-gray-800">{{ item.body }}</p>
                  }
                  <dl class="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[max-content_1fr]">
                    <dt class="font-medium">{{ text.fields.status }}</dt>
                    <dd data-testid="notification-status">{{ statusLabels[item.status] }}</dd>
                    @if (item.attempts !== undefined) {
                      <dt class="font-medium">{{ text.fields.attempts }}</dt>
                      <dd>{{ item.attempts }}</dd>
                    }
                    @if (item.scheduledFor) {
                      <dt class="font-medium">{{ text.fields.scheduledFor }}</dt>
                      <dd>{{ when(item.scheduledFor) }}</dd>
                    }
                    <dt class="font-medium">{{ text.fields.sentAt }}</dt>
                    <dd>{{ item.sentAt ? when(item.sentAt) : text.notSent }}</dd>
                    <dt class="font-medium">{{ text.fields.createdAt }}</dt>
                    <dd>{{ when(item.createdAt) }}</dd>
                  </dl>
                  <p class="text-sm">
                    <a class="sm-link" [routerLink]="appointmentPath(item.appointmentId)">{{
                      text.openAppointment
                    }}</a>
                  </p>
                </li>
              }
            </ul>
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
export class NotificationsPageComponent {
  private readonly api = inject(NotificationsApi);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly reload$ = new Subject<void>();

  protected readonly text = NOTIFICATION_MESSAGES;
  protected readonly types = NOTIFICATION_TYPE_VALUES;
  protected readonly typeLabels = NOTIFICATION_TYPE_LABELS;
  protected readonly statusLabels = NOTIFICATION_STATUS_LABELS;
  private readonly zone = browserTimeZone();

  protected readonly type = new FormControl<NotificationType | ''>('', { nonNullable: true });

  private readonly query$ = this.route.queryParamMap.pipe(
    map((params) => parseListQuery(params, NOTIFICATIONS_QUERY_SHAPE)),
  );
  protected readonly query = toSignal(this.query$, { requireSync: true });

  protected readonly state = toSignal(
    combineLatest([this.query$, this.reload$.pipe(startWith(undefined))]).pipe(
      switchMap(([q]) =>
        toRemoteState(this.api.listMine({ type: q.tipo, page: q.pagina, pageSize: q.itens })),
      ),
    ),
    { initialValue: LOADING as RemoteState<Page<Notification>> },
  );

  protected readonly emptyDescription = computed(() =>
    this.query().tipo ? this.text.emptyFilteredDescription : this.text.emptyDescription,
  );

  constructor() {
    effect(() => this.type.setValue(this.query().tipo ?? '', { emitEvent: false }));
  }

  /** Mais recente primeiro dentro da página (a API não expõe ordenação em #31). */
  protected sorted(items: readonly Notification[]): Notification[] {
    return [...items].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  /** As notificações não trazem o fuso do prestador: datas no fuso do dispositivo. */
  protected when(instant: Instant): string {
    return formatInZone(instant, this.zone);
  }

  protected appointmentPath(id: string): string {
    return APPOINTMENT_PATH[this.session.role() ?? 'Customer'](id);
  }

  protected applyFilter(event: Event): void {
    event.preventDefault();
    this.navigate({ ...this.query(), tipo: this.type.value || undefined, pagina: 1 });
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

  private navigate(query: NotificationsQuery): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: serializeListQuery(query, NOTIFICATIONS_QUERY_SHAPE),
      queryParamsHandling: 'merge',
    });
  }
}
