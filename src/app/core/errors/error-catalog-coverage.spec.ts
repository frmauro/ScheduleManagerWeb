import { API_ERROR_CODES, ERROR_MESSAGES, NETWORK_ERROR_MESSAGE } from './error-messages';

/**
 * SC-007: o catálogo de `error-messages.ts` é igual à tabela de
 * `specs/001-scheduling-web-app/contracts/error-catalog.md` (copiada abaixo; ao mudar o contrato,
 * atualize as duas) e nenhuma mensagem vaza texto em inglês.
 */
const CONTRACT_TABLE: readonly (readonly [string, string])[] = [
  ['validation.failed', 'Alguns campos precisam de correção.'],
  [
    'server.internal_error',
    'Algo deu errado do nosso lado. Tente novamente. Código para suporte: {traceId}',
  ],
  ['route.not_found', 'Página não encontrada.'],
  ['auth.unauthenticated', 'Sua sessão expirou. Entre novamente.'],
  ['auth.invalid_credentials', 'E-mail ou senha inválidos.'],
  ['auth.forbidden', 'Você não tem permissão para esta ação.'],
  ['user.email_taken', 'Este e-mail já está em uso.'],
  ['user.not_found', 'Usuário não encontrado.'],
  ['provider.not_found', 'Prestador não encontrado.'],
  ['provider.inactive', 'Este prestador não está aceitando reservas no momento.'],
  ['service.not_found', 'Serviço não encontrado ou indisponível.'],
  ['service.inactive', 'Este serviço não está mais disponível.'],
  ['service.name_taken', 'Você já tem um serviço com este nome.'],
  [
    'service.in_use',
    'Este serviço já foi agendado e não pode ser excluído. Você pode desativá-lo.',
  ],
  [
    'schedule.invalid_working_hours',
    'Revise as faixas de horário: o início deve ser antes do fim e as faixas não podem se sobrepor.',
  ],
  ['schedule.invalid_exception', 'Revise os dados da exceção.'],
  ['schedule.exception_in_past', 'Não é possível criar exceções em datas passadas.'],
  ['schedule.special_hours_overlap', 'Já existe um horário especial nessas datas.'],
  ['schedule.exception_not_found', 'Esta exceção já foi removida.'],
  ['availability.date_in_past', 'Escolha uma data a partir de hoje.'],
  [
    'availability.beyond_horizon',
    'O prestador ainda não abriu a agenda para esta data. Escolha uma data mais próxima.',
  ],
  ['availability.outside_working_hours', 'Este horário está fora do expediente do prestador.'],
  ['availability.closed', 'O prestador não atende nesta data.'],
  ['availability.misaligned_start', 'Este horário não é válido para a agenda do prestador.'],
  ['availability.too_soon', 'Este horário exige mais antecedência para ser reservado.'],
  ['appointment.not_found', 'Agendamento não encontrado.'],
  ['appointment.slot_unavailable', 'Este horário acabou de ser ocupado. Escolha outro.'],
  ['appointment.customer_overlap', 'Você já tem um agendamento nesse horário.'],
  [
    'appointment.concurrency_conflict',
    'Este agendamento foi alterado por outra pessoa. Veja o status atual.',
  ],
  [
    'appointment.precondition_failed',
    'Este agendamento foi alterado por outra pessoa. Veja o status atual.',
  ],
  [
    'appointment.invalid_transition',
    'Esta ação não é mais possível para o status atual do agendamento.',
  ],
  [
    'appointment.cancellation_window',
    'O prazo para cancelar pelo site terminou: este prestador exige antecedência mínima. Entre em contato com o prestador.',
  ],
  ['appointment.already_started', 'Este atendimento já começou e não pode mais ser cancelado.'],
  [
    'appointment.not_started',
    'O atendimento ainda não começou. Só é possível concluí-lo após o horário de início.',
  ],
  [
    'idempotency.key_reused',
    'Não foi possível concluir a reserva. Revise os dados e confirme novamente.',
  ],
  ['admin.cannot_deactivate_self', 'Você não pode desativar a sua própria conta.'],
  ['http.error', 'Não foi possível concluir a solicitação. Código para suporte: {traceId}'],
];

/** Palavras que denunciam mensagem técnica ou em inglês. */
const ENGLISH =
  /\b(error|failed|failure|invalid|not found|unauthori[sz]ed|forbidden|please|try again|conflict|exception|null|undefined)\b/i;

describe('cobertura do catálogo de erros (SC-007)', () => {
  it('tem exatamente os códigos da tabela do contrato, na mesma ordem', () => {
    expect([...API_ERROR_CODES]).toEqual(CONTRACT_TABLE.map(([code]) => code));
  });

  for (const [code, message] of CONTRACT_TABLE) {
    it(`${code} usa a mensagem do contrato`, () => {
      expect(ERROR_MESSAGES[code as keyof typeof ERROR_MESSAGES].message).toBe(message);
    });
  }

  it('nenhuma mensagem contém texto em inglês', () => {
    const messages = [
      ...Object.values(ERROR_MESSAGES).map((m) => m.message),
      NETWORK_ERROR_MESSAGE,
    ];
    for (const message of messages) {
      expect(ENGLISH.test(message), message).toBe(false);
    }
  });
});
