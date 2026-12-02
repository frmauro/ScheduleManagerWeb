import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import type { Notification, Page } from '../models/api-models';
import { NotificationsApi } from './notifications.api';

const PAGE: Page<Notification> = {
  items: [
    {
      id: 'n1',
      appointmentId: 'a1',
      type: 'AppointmentReminder',
      channel: 'Email',
      subject: 'Lembrete',
      body: 'Seu horário é amanhã.',
      status: 'Pending',
      attempts: 0,
      scheduledFor: '2026-12-01T09:00:00-03:00',
      sentAt: null,
      createdAt: '2026-11-30T09:00:00-03:00',
    },
  ],
  page: 2,
  pageSize: 10,
  totalCount: 11,
  totalPages: 2,
};

describe('NotificationsApi (operação #31)', () => {
  let api: NotificationsApi;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(NotificationsApi);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('#31 GET /notifications/me com type, page e pageSize', async () => {
    const promise = firstValueFrom(
      api.listMine({ type: 'AppointmentReminder', page: 2, pageSize: 10 }),
    );
    const req = httpMock.expectOne((r) => r.url === '/notifications/me');
    expect(req.request.method).toBe('GET');
    expect(req.request.urlWithParams).toBe(
      '/notifications/me?page=2&pageSize=10&type=AppointmentReminder',
    );
    req.flush(PAGE);
    expect(await promise).toEqual(PAGE);
  });

  it('#31 sem filtros não envia parâmetros', () => {
    void firstValueFrom(api.listMine());
    const req = httpMock.expectOne('/notifications/me');
    expect(req.request.params.keys()).toEqual([]);
    req.flush(PAGE);
  });
});
