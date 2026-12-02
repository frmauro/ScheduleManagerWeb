import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, type Observable } from 'rxjs';
import { NotificationsApi, type MyNotificationsQuery } from '../../core/api/notifications.api';
import { SessionStore } from '../../core/auth/session.store';
import type { Notification, Page } from '../../core/models/api-models';
import type { Role } from '../../core/models/enums';
import { authResponse } from '../auth/auth-test-helpers';
import { NotificationsPageComponent } from './notifications.page';

function notification(
  id: string,
  createdAt: string,
  body = 'Seu agendamento foi criado.',
): Notification {
  return {
    id,
    appointmentId: `appt-${id}`,
    type: 'AppointmentCreated',
    channel: 'Email',
    subject: `Assunto ${id}`,
    body,
    status: 'Sent',
    attempts: 1,
    scheduledFor: createdAt,
    sentAt: createdAt,
    createdAt,
  };
}

class FakeNotificationsApi {
  readonly queries: MyNotificationsQuery[] = [];
  items: Notification[] = [
    notification('old', '2026-11-30T10:00:00-03:00'),
    notification('new', '2026-12-01T10:00:00-03:00', '<b>negrito</b>'),
  ];
  listMine(query: MyNotificationsQuery): Observable<Page<Notification>> {
    this.queries.push(query);
    return of({
      items: this.items,
      page: 1,
      pageSize: 20,
      totalCount: this.items.length,
      totalPages: 1,
    });
  }
}

async function setup(role: Role = 'Customer', url = '/', items?: Notification[]) {
  const api = new FakeNotificationsApi();
  if (items) {
    api.items = items;
  }
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: '', component: NotificationsPageComponent }]),
      { provide: NotificationsApi, useValue: api },
    ],
  });
  TestBed.inject(SessionStore).start(authResponse(role));
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, NotificationsPageComponent);
  harness.detectChanges();
  return { api, harness, root: harness.routeNativeElement as HTMLElement };
}

function links(root: HTMLElement): (string | null)[] {
  return Array.from(root.querySelectorAll('[data-testid="notification"] a')).map((a) =>
    a.getAttribute('href'),
  );
}

describe('NotificationsPageComponent (FR-049)', () => {
  it('lista da mais recente para a mais antiga, com conteúdo em texto puro', async () => {
    const { root } = await setup();
    const items = root.querySelectorAll('[data-testid="notification"]');
    expect(items[0]?.textContent).toContain('Assunto new');
    expect(items[1]?.textContent).toContain('Assunto old');
    expect(items[0]?.querySelector('b')).toBeNull();
    expect(items[0]?.textContent).toContain('<b>negrito</b>');
    expect(items[0]?.querySelector('[data-testid="notification-type"]')?.textContent).toContain(
      'Agendamento criado',
    );
    expect(items[0]?.querySelector('[data-testid="notification-status"]')?.textContent).toContain(
      'Enviada',
    );
  });

  for (const [role, prefix] of [
    ['Customer', '/cliente/agendamentos/'],
    ['Provider', '/prestador/agendamentos/'],
    ['Admin', '/admin/agendamentos/'],
  ] as const) {
    it(`${role}: o link aponta para ${prefix}:id`, async () => {
      const { root } = await setup(role);
      expect(links(root)).toEqual([`${prefix}appt-new`, `${prefix}appt-old`]);
    });
  }

  it('filtro tipo na URL vai para a consulta', async () => {
    const { api } = await setup('Customer', '/?tipo=AppointmentReminder&pagina=2');
    expect(api.queries.at(-1)).toEqual({ type: 'AppointmentReminder', page: 2, pageSize: 20 });
  });

  it('aplicar o filtro grava tipo na URL e volta à página 1', async () => {
    const { root, harness } = await setup('Customer', '/?pagina=3');
    const select = root.querySelector<HTMLSelectElement>('#sm-notifications-type');
    if (!select) {
      throw new Error('select não encontrado');
    }
    select.value = 'AppointmentReminder';
    select.dispatchEvent(new Event('change'));
    root.querySelector('form')?.dispatchEvent(new Event('submit'));
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/?tipo=AppointmentReminder');
  });

  it('sem notificações → estado vazio', async () => {
    const { root } = await setup('Customer', '/', []);
    expect(root.textContent).toContain('Sem notificações');
  });
});
