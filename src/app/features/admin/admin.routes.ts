import type { Routes } from '@angular/router';
import { ADMIN_MESSAGES } from '../../core/i18n/admin.messages';
import { APPOINTMENT_MESSAGES } from '../../core/i18n/appointments.messages';
import { NOTIFICATION_MESSAGES } from '../../core/i18n/notifications.messages';
import { AREA_NOT_FOUND_ROUTE } from '../errors/area-fallback.routes';

/**
 * Área do Admin (`/admin`, contracts/routes.md). Sem listagem geral de agendamentos e sem
 * criação de Admin: a API não oferece (FR-054).
 */
export const ADMIN_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'usuarios' },
  {
    path: 'usuarios',
    title: ADMIN_MESSAGES.users.pageTitle,
    loadComponent: () => import('./users.page').then((m) => m.UsersPageComponent),
  },
  {
    path: 'notificacoes',
    title: ADMIN_MESSAGES.audit.pageTitle,
    loadComponent: () =>
      import('./notifications-audit.page').then((m) => m.NotificationsAuditPageComponent),
  },
  {
    path: 'agendamentos',
    title: ADMIN_MESSAGES.lookup.pageTitle,
    loadComponent: () =>
      import('./appointment-lookup.page').then((m) => m.AppointmentLookupPageComponent),
  },
  {
    path: 'agendamentos/:id',
    title: APPOINTMENT_MESSAGES.pageTitle,
    loadComponent: () =>
      import('../appointments/appointment-detail.page').then(
        (m) => m.AppointmentDetailPageComponent,
      ),
  },
  {
    path: 'minhas-notificacoes',
    title: NOTIFICATION_MESSAGES.pageTitle,
    loadComponent: () =>
      import('../notifications/notifications.page').then((m) => m.NotificationsPageComponent),
  },
  AREA_NOT_FOUND_ROUTE,
];
