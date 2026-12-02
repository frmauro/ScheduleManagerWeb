import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  signal,
  type OnInit,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AppointmentsApi } from '../../core/api/appointments.api';
import { APP_PATHS } from '../../core/config/app-paths';
import { isUuid } from '../../core/domain/uuid';
import { isApiError } from '../../core/errors/api-error';
import { resolveErrorMessage } from '../../core/errors/error-messages';
import { ADMIN_MESSAGES } from '../../core/i18n/admin.messages';
import { ButtonDirective } from '../../shared/ui/button.directive';

/**
 * Busca de agendamento por ID (`/admin/agendamentos?id=`, FR-053): valida o UUID, confere que o
 * agendamento existe e abre o detalhe; `404` → "Agendamento não encontrado.". Não há listagem
 * geral de agendamentos (FR-054).
 */
@Component({
  selector: 'sm-appointment-lookup-page',
  standalone: true,
  imports: [ReactiveFormsModule, ButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto max-w-xl px-4 py-8">
      <h1>{{ text.title }}</h1>
      <p class="mt-2 text-gray-700">{{ text.intro }}</p>

      <form class="sm-card mt-6 flex flex-col gap-3" novalidate (submit)="search($event)">
        <div>
          <label class="sm-label" for="sm-lookup-id">{{ text.id }}</label>
          <input
            id="sm-lookup-id"
            class="sm-input"
            autocomplete="off"
            spellcheck="false"
            [formControl]="idControl"
            [attr.aria-invalid]="error() ? 'true' : null"
            [attr.aria-describedby]="error() ? 'sm-lookup-error' : 'sm-lookup-hint'"
          />
          <p id="sm-lookup-hint" class="sm-hint">{{ text.idHint }}</p>
          @if (error(); as message) {
            <p id="sm-lookup-error" class="sm-error" role="alert" data-testid="lookup-error">
              {{ message }}
            </p>
          }
        </div>
        <button type="submit" smButton="primary" [loading]="searching()">
          {{ searching() ? text.searching : text.search }}
        </button>
      </form>
    </section>
  `,
})
export class AppointmentLookupPageComponent implements OnInit {
  /** `?id=` (contracts/routes.md): pré-preenche o campo. */
  readonly id = input<string>();

  private readonly api = inject(AppointmentsApi);
  private readonly router = inject(Router);

  protected readonly text = ADMIN_MESSAGES.lookup;
  protected readonly idControl = new FormControl('', { nonNullable: true });
  protected readonly searching = signal(false);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    const initial = this.id();
    if (initial) {
      this.idControl.setValue(initial);
    }
  }

  protected search(event: Event): void {
    event.preventDefault();
    if (this.searching()) {
      return;
    }
    const id = this.idControl.value.trim();
    if (!isUuid(id)) {
      this.error.set(this.text.invalidId);
      return;
    }
    this.error.set(null);
    this.searching.set(true);
    this.api
      .get(id)
      .pipe(finalize(() => this.searching.set(false)))
      .subscribe({
        next: () => void this.router.navigateByUrl(APP_PATHS.admin.appointment(id)),
        error: (error: unknown) => {
          if (isApiError(error)) {
            this.error.set(error.status === 404 ? this.text.notFound : resolveErrorMessage(error));
          }
        },
      });
  }
}
