import type { Routes } from '@angular/router';
import { NOTIFICATION_MESSAGES } from '../../core/i18n/notifications.messages';
import { AREA_NOT_FOUND_ROUTE } from '../errors/area-fallback.routes';

/** Área do Admin (`/admin`). As telas de administração entram com a US8. */
export const ADMIN_ROUTES: Routes = [
  {
    path: 'minhas-notificacoes',
    title: NOTIFICATION_MESSAGES.pageTitle,
    loadComponent: () =>
      import('../notifications/notifications.page').then((m) => m.NotificationsPageComponent),
  },
  AREA_NOT_FOUND_ROUTE,
];
