const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Identificador no formato UUID (ex.: busca de agendamento por ID, FR-053). */
export function isUuid(value: string): boolean {
  return UUID.test(value.trim());
}
