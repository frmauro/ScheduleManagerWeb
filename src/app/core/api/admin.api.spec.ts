import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { AdminApi } from './admin.api';

const EMPTY = { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0 };

describe('AdminApi (operações #32–#34)', () => {
  let api: AdminApi;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(AdminApi);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('#32 GET /admin/users com role, isActive e q', () => {
    void firstValueFrom(
      api.listUsers({ role: 'Provider', isActive: false, q: 'ana@x.com', page: 2, pageSize: 10 }),
    );
    const req = httpMock.expectOne((r) => r.url === '/admin/users');
    expect(req.request.method).toBe('GET');
    expect(req.request.urlWithParams).toBe(
      '/admin/users?page=2&pageSize=10&role=Provider&isActive=false&q=ana%40x.com',
    );
    req.flush(EMPTY);
  });

  it('#32 sem filtros não envia parâmetros', () => {
    void firstValueFrom(api.listUsers());
    const req = httpMock.expectOne('/admin/users');
    expect(req.request.params.keys()).toEqual([]);
    req.flush(EMPTY);
  });

  it('#33 PATCH /admin/users/{id}/status com { isActive } → 204', async () => {
    const promise = firstValueFrom(api.setUserStatus('u1', false), { defaultValue: undefined });
    const req = httpMock.expectOne('/admin/users/u1/status');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ isActive: false });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await expect(promise).resolves.toBeNull();
  });

  it('#34 GET /admin/notifications com status e appointmentId', () => {
    void firstValueFrom(api.listNotifications({ status: 'Failed', appointmentId: 'a1' }));
    const req = httpMock.expectOne((r) => r.url === '/admin/notifications');
    expect(req.request.method).toBe('GET');
    expect(req.request.urlWithParams).toBe('/admin/notifications?status=Failed&appointmentId=a1');
    req.flush(EMPTY);
  });
});
