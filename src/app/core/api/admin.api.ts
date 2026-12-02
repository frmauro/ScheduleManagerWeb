import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { Notification, Page, PageQuery, UserSummary, Uuid } from '../models/api-models';
import type { NotificationStatus, Role } from '../models/enums';
import { API } from './endpoints';
import { toHttpParams } from './http-params';

export interface AdminUsersQuery extends PageQuery {
  readonly role?: Role;
  readonly isActive?: boolean;
  /** Nome ou e-mail. */
  readonly q?: string;
}

export interface AdminNotificationsQuery extends PageQuery {
  readonly status?: NotificationStatus;
  readonly appointmentId?: Uuid;
}

/** Administração: #32–#34 (contracts/api-services.md). Não há listagem geral de agendamentos. */
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);

  /** #32 — usuários filtrados por perfil, situação e texto. */
  listUsers(query: AdminUsersQuery = {}): Observable<Page<UserSummary>> {
    return this.http.get<Page<UserSummary>>(API.admin.users, {
      params: toHttpParams({
        page: query.page,
        pageSize: query.pageSize,
        role: query.role,
        isActive: query.isActive,
        q: query.q,
      }),
    });
  }

  /** #33 — ativa/desativa (`204`); `422 admin.cannot_deactivate_self` na própria conta. */
  setUserStatus(userId: Uuid, isActive: boolean): Observable<void> {
    return this.http.patch<void>(API.admin.userStatus(userId), { isActive });
  }

  /** #34 — auditoria de notificações por situação e agendamento. */
  listNotifications(query: AdminNotificationsQuery = {}): Observable<Page<Notification>> {
    return this.http.get<Page<Notification>>(API.admin.notifications, {
      params: toHttpParams({
        page: query.page,
        pageSize: query.pageSize,
        status: query.status,
        appointmentId: query.appointmentId,
      }),
    });
  }
}
