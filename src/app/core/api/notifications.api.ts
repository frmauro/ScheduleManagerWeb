import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { Notification, Page, PageQuery } from '../models/api-models';
import type { NotificationType } from '../models/enums';
import { API } from './endpoints';
import { toHttpParams } from './http-params';

export interface MyNotificationsQuery extends PageQuery {
  readonly type?: NotificationType;
}

/** Notificações do usuário autenticado: #31 (contracts/api-services.md). Qualquer perfil. */
@Injectable({ providedIn: 'root' })
export class NotificationsApi {
  private readonly http = inject(HttpClient);

  /** #31 — caixa de entrada paginada, filtrável por `type`. */
  listMine(query: MyNotificationsQuery = {}): Observable<Page<Notification>> {
    return this.http.get<Page<Notification>>(API.notifications.mine, {
      params: toHttpParams({ page: query.page, pageSize: query.pageSize, type: query.type }),
    });
  }
}
