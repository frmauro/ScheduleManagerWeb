import { expect, test } from '@playwright/test';
import type { Appointment, LocalDate, Service } from '../app/core/models/api-models';
import {
  bookFirstSlot,
  createCustomer,
  createProvider,
  createService,
  nextWeekday,
  setWorkingHours,
  type Actor,
  type ProviderActor,
} from './fixtures/factories';
import { expectNoA11yViolations } from './support/a11y';
import { injectSession } from './support/session';

// SC-009 — auditoria axe nas telas críticas, no celular (360 px) e no desktop.

const VIEWPORTS = [
  { name: 'celular 360 px', viewport: { width: 360, height: 740 } },
  { name: 'desktop', viewport: { width: 1280, height: 800 } },
] as const;

interface World {
  readonly provider: ProviderActor;
  readonly service: Service;
  readonly customer: Actor;
  readonly date: LocalDate;
  readonly appointment: Appointment;
}

let world: World;

test.beforeAll(async () => {
  const provider = await createProvider();
  const service = await createService(provider);
  await setWorkingHours(provider);
  const customer = await createCustomer();
  const date = nextWeekday('Wednesday', provider.timeZoneId);
  const appointment = await bookFirstSlot(customer, provider, service, date);
  world = { provider, service, customer, date, appointment };
});

test.afterAll(async () => {
  await world.provider.api.dispose();
  await world.customer.api.dispose();
});

for (const { name, viewport } of VIEWPORTS) {
  test.describe(`a11y — ${name}`, () => {
    test.use({ viewport });

    test('busca de prestadores', async ({ page }) => {
      await page.goto(`/?q=${encodeURIComponent(world.provider.displayName)}`);
      await expect(
        page.getByRole('link', { name: new RegExp(world.provider.displayName) }),
      ).toBeVisible();
      await expectNoA11yViolations(page);
    });

    test('página do prestador com horários livres', async ({ page }) => {
      const { provider, service, date } = world;
      await page.goto(`/prestadores/${provider.providerId}?servico=${service.id}&data=${date}`);
      await expect(page.getByRole('button', { name: /^Reservar às / }).first()).toBeVisible();
      await expectNoA11yViolations(page);
    });

    test('resumo da reserva', async ({ page }) => {
      const { provider, service, date, customer } = world;
      await injectSession(page, customer);
      await page.goto(`/prestadores/${provider.providerId}?servico=${service.id}&data=${date}`);
      await page
        .getByRole('button', { name: /^Reservar às / })
        .first()
        .click();
      await expect(page.getByRole('heading', { name: 'Resumo da reserva' })).toBeVisible();
      await expectNoA11yViolations(page);
    });

    test('diálogo de cancelamento', async ({ page }) => {
      await injectSession(page, world.customer);
      await page.goto(`/cliente/agendamentos/${world.appointment.id}`);
      await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectNoA11yViolations(page);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });

    test('editor de expediente', async ({ page }) => {
      await injectSession(page, world.provider);
      await page.goto('/prestador/expediente');
      await expect(page.getByRole('button', { name: 'Salvar expediente' })).toBeVisible();
      await expectNoA11yViolations(page);
    });
  });
}
