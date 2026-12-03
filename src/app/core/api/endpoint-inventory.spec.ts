import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { Observable } from 'rxjs';
import { AdminApi } from './admin.api';
import { AppointmentsApi } from './appointments.api';
import { AuthApi } from './auth.api';
import { CustomersApi } from './customers.api';
import { API, ENDPOINT_INVENTORY, type EndpointInventoryItem } from './endpoints';
import { NotificationsApi } from './notifications.api';
import { ProvidersApi } from './providers.api';
import { ScheduleApi } from './schedule.api';
import { ServicesApi } from './services.api';

/**
 * SC-006: as 34 operações do contrato são todas chamadas por algum método de `*.api.ts`, cada
 * método usa exatamente o verbo e o caminho do inventário e nenhuma rota fica fora dele.
 */

const ID = 'id-1';

interface Apis {
  readonly auth: AuthApi;
  readonly customers: CustomersApi;
  readonly providers: ProvidersApi;
  readonly services: ServicesApi;
  readonly schedule: ScheduleApi;
  readonly appointments: AppointmentsApi;
  readonly notifications: NotificationsApi;
  readonly admin: AdminApi;
}

/** Um caso por operação: número do inventário → chamada do serviço que a usa. */
const CALLS: Record<number, (apis: Apis) => Observable<unknown>> = {
  1: (a) => a.auth.registerCustomer({} as never),
  2: (a) => a.auth.registerProvider({} as never),
  3: (a) => a.auth.login({ email: 'a@b.c', password: 'x' }),
  4: (a) => a.auth.me(),
  5: (a) => a.customers.getMe(),
  6: (a) => a.customers.updateMe({} as never),
  7: (a) => a.customers.listMyAppointments(),
  8: (a) => a.providers.search(),
  9: (a) => a.providers.getPublic(ID),
  10: (a) => a.providers.getMe(),
  11: (a) => a.providers.updateMe({} as never),
  12: (a) => a.providers.updateBookingPolicy({} as never),
  13: (a) => a.providers.listMyAppointments(),
  14: (a) => a.services.listPublic(ID),
  15: (a) => a.services.listMine(),
  16: (a) => a.services.create({} as never),
  17: (a) => a.services.update(ID, {} as never),
  18: (a) => a.services.delete(ID),
  19: (a) => a.services.setStatus(ID, false),
  20: (a) => a.schedule.getWeekly(),
  21: (a) => a.schedule.replaceWorkingHours({ days: [] }),
  22: (a) => a.schedule.listExceptions(),
  23: (a) => a.schedule.createException({} as never),
  24: (a) => a.schedule.deleteException(ID),
  25: (a) => a.providers.availability(ID, { serviceId: ID, date: '2030-01-01' }),
  26: (a) => a.appointments.create({ providerId: ID, serviceId: ID, startAt: 'x' }, ID),
  27: (a) => a.appointments.get(ID),
  28: (a) => a.appointments.confirm(ID, 'W/"1"'),
  29: (a) => a.appointments.cancel(ID, 'W/"1"', { reason: 'motivo' }),
  30: (a) => a.appointments.complete(ID, 'W/"1"'),
  31: (a) => a.notifications.listMine(),
  32: (a) => a.admin.listUsers(),
  33: (a) => a.admin.setUserStatus(ID, false),
  34: (a) => a.admin.listNotifications(),
};

/** Troca os parâmetros `{nome}` do contrato pelo id de teste. */
function concretePath(item: EndpointInventoryItem): string {
  return item.path.replace(/\{[a-zA-Z]+\}/g, ID);
}

/** Todas as rotas declaradas em `API`, com o id de teste nas que recebem parâmetro. */
function declaredRoutes(node: unknown): string[] {
  if (typeof node === 'string') {
    return [node];
  }
  if (typeof node === 'function') {
    return [(node as (id: string) => string)(ID)];
  }
  return Object.values(node as Record<string, unknown>).flatMap(declaredRoutes);
}

describe('inventário de endpoints (SC-006)', () => {
  let apis: Apis;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    apis = {
      auth: TestBed.inject(AuthApi),
      customers: TestBed.inject(CustomersApi),
      providers: TestBed.inject(ProvidersApi),
      services: TestBed.inject(ServicesApi),
      schedule: TestBed.inject(ScheduleApi),
      appointments: TestBed.inject(AppointmentsApi),
      notifications: TestBed.inject(NotificationsApi),
      admin: TestBed.inject(AdminApi),
    };
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('tem 34 operações únicas, numeradas de 1 a 34', () => {
    expect(ENDPOINT_INVENTORY.map((item) => item.id)).toEqual(
      Array.from({ length: 34 }, (_, i) => i + 1),
    );
    const keys = ENDPOINT_INVENTORY.map((item) => `${item.method} ${item.path}`);
    expect(new Set(keys).size).toBe(34);
  });

  it('há um caso de teste para cada operação', () => {
    expect(Object.keys(CALLS).map(Number)).toEqual(ENDPOINT_INVENTORY.map((item) => item.id));
  });

  for (const item of ENDPOINT_INVENTORY) {
    it(`#${item.id} ${item.method} ${item.path}`, () => {
      CALLS[item.id](apis).subscribe({ error: () => undefined });
      const req = httpMock.expectOne(() => true);
      expect(req.request.method).toBe(item.method);
      expect(req.request.url).toBe(concretePath(item));
      req.flush(null);
    });
  }

  it('nenhuma rota declarada em API fica fora do inventário', () => {
    const inventory = new Set(ENDPOINT_INVENTORY.map(concretePath));
    for (const route of declaredRoutes(API)) {
      expect(inventory.has(route), route).toBe(true);
    }
  });

  it('todo caminho do inventário é declarado em API', () => {
    const declared = new Set(declaredRoutes(API));
    for (const item of ENDPOINT_INVENTORY) {
      expect(declared.has(concretePath(item)), item.path).toBe(true);
    }
  });
});
