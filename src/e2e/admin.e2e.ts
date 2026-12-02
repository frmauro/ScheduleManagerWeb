import { expect, test } from '@playwright/test';
import type { Notification, Page as ApiPage } from '../app/core/models/api-models';
import { ApiClient } from './fixtures/api-client';
import {
  ADMIN_CREDENTIALS,
  bookFirstSlot,
  createCustomer,
  createProvider,
  createService,
  loginAsAdmin,
  nextWeekday,
  setWorkingHours,
} from './fixtures/factories';
import { expectNoA11yViolations } from './support/a11y';
import { injectSession } from './support/session';

// US8 — administração contra a API real.

test('cenário 15: desativa um prestador (some da busca); a própria linha não permite desativar', async ({
  page,
}) => {
  const admin = await loginAsAdmin();
  const provider = await createProvider();
  await injectSession(page, admin);

  await page.goto(`/admin/usuarios?q=${encodeURIComponent(provider.email)}`);
  const row = page.getByTestId('user-row');
  await expect(row).toHaveCount(1);
  await expect(row.getByTestId('user-status')).toHaveText('Ativo');
  await expectNoA11yViolations(page);

  await row.getByRole('button', { name: 'Desativar Prestador E2E' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText(
    'O prestador deixará de aparecer no catálogo e não aceitará novas reservas.',
  );
  await confirm.getByRole('button', { name: 'Desativar' }).click();
  await expect(row.getByTestId('user-status')).toHaveText('Inativo');

  // Some da busca pública e o perfil público responde 404.
  await page.goto(`/?q=${encodeURIComponent(provider.displayName)}`);
  await expect(page.getByRole('link', { name: new RegExp(provider.displayName) })).toHaveCount(0);
  const anonymous = await ApiClient.create();
  expect((await anonymous.raw('GET', `/providers/${provider.providerId}`)).status()).toBe(404);
  await anonymous.dispose();

  // Linha do próprio Admin: ação indisponível, com explicação.
  await page.goto(`/admin/usuarios?q=${encodeURIComponent(ADMIN_CREDENTIALS.email)}`);
  const self = page.getByTestId('user-row').filter({ hasText: ADMIN_CREDENTIALS.email });
  await expect(self.getByRole('button', { name: 'Desativar' })).toBeDisabled();
  await expect(self).toContainText('Você não pode desativar a sua própria conta.');

  await admin.api.dispose();
  await provider.api.dispose();
});

test('cenário 16: pela auditoria, abre o agendamento e cancela em nome do cliente', async ({
  page,
}) => {
  const admin = await loginAsAdmin();
  const provider = await createProvider();
  const service = await createService(provider);
  await setWorkingHours(provider);
  const customer = await createCustomer();
  const appointment = await bookFirstSlot(
    customer,
    provider,
    service,
    nextWeekday('Friday', provider.timeZoneId),
  );
  await expect
    .poll(
      async () =>
        (
          await admin.api.get<ApiPage<Notification>>('/admin/notifications', {
            appointmentId: appointment.id,
          })
        ).totalCount,
    )
    .toBeGreaterThanOrEqual(1);
  await injectSession(page, admin);

  await page.goto(`/admin/notificacoes?agendamento=${appointment.id}`);
  const rows = page.getByTestId('audit-row');
  await expect(rows.first()).toBeVisible();
  await expectNoA11yViolations(page);
  await rows.first().getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`/admin/agendamentos/${appointment.id}$`));
  await expect(page.getByTestId('appointment-status')).toContainText('Pendente');

  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Motivo do cancelamento').fill('Pedido do cliente por telefone');
  await dialog.getByRole('button', { name: 'Cancelar agendamento' }).click();
  await expect(dialog).toContainText('Escolha em nome de quem o cancelamento é feito.');
  await dialog.getByLabel('Em nome do cliente').check();
  await expectNoA11yViolations(page);
  await dialog.getByRole('button', { name: 'Cancelar agendamento' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('appointment-status')).toContainText('Cancelado pelo cliente');

  await admin.api.dispose();
  await customer.api.dispose();
  await provider.api.dispose();
});

test('US8 #6: busca por ID inexistente → "Agendamento não encontrado."', async ({ page }) => {
  const admin = await loginAsAdmin();
  await injectSession(page, admin);

  await page.goto('/admin/agendamentos');
  const field = page.getByLabel('ID do agendamento');
  await field.fill('não é um id');
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(page.getByTestId('lookup-error')).toHaveText(
    'Informe um identificador válido (UUID).',
  );

  await field.fill(crypto.randomUUID());
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(page.getByTestId('lookup-error')).toHaveText('Agendamento não encontrado.');
  await expectNoA11yViolations(page);

  await admin.api.dispose();
});
