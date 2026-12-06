const dateTime = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Bogota',
});

const date = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeZone: 'UTC' });

export function formatDateTime(value: string | null | undefined) {
  return value ? dateTime.format(new Date(value)) : '—';
}

/** Fecha `AAAA-MM-DD` sin corrimiento de zona horaria. */
export function formatDate(value: string | null | undefined) {
  return value ? date.format(new Date(`${value}T00:00:00Z`)) : '—';
}
