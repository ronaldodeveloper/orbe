const DATE_TIME = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const TIME = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });

const DAY_MONTH = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' });

const FULL_DATE = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });

const SHORT_DATE = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });

const CURRENCY = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});

const CURRENCY_EXACT = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatTime(value: string | Date | null | undefined): string {
  const date = toDate(value);
  return date ? TIME.format(date) : '—';
}

export function formatDateTime(value: string | Date | null | undefined): string {
  const date = toDate(value);
  return date ? DATE_TIME.format(date).replace(',', ' ·') : '—';
}

export function formatFullDate(value: string | Date | null | undefined): string {
  const date = toDate(value);
  return date ? FULL_DATE.format(date) : '—';
}

export function formatDayMonth(value: string | Date | null | undefined): string {
  const date = toDate(value);
  return date ? DAY_MONTH.format(date).replace('.', '') : '—';
}

export function formatShortDate(value: string | Date | null | undefined): string {
  const date = toDate(value);
  return date ? SHORT_DATE.format(date) : '—';
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Rótulo amigável: "Agora", "12 min", "Hoje · 14:32", "Ontem · 09:10", "18 dez · 16:40". */
export function formatRelative(value: string | Date | null | undefined, now: Date = new Date()): string {
  const date = toDate(value);
  if (!date) return '—';

  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return 'Agora';
  if (diffMin < 60) return `${diffMin} min`;

  const dayDiff = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (dayDiff === 0) return `Hoje · ${TIME.format(date)}`;
  if (dayDiff === 1) return `Ontem · ${TIME.format(date)}`;
  if (dayDiff < 7) return `${DAY_MONTH.format(date).replace('.', '')} · ${TIME.format(date)}`;
  return `${SHORT_DATE.format(date)} · ${TIME.format(date)}`;
}

/** Tempo curto para listas de conversa: hora se hoje, "Ontem", ou data curta. */
export function formatListTime(value: string | Date | null | undefined, now: Date = new Date()): string {
  const date = toDate(value);
  if (!date) return '';
  const dayDiff = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (dayDiff <= 0) return TIME.format(date);
  if (dayDiff === 1) return 'Ontem';
  if (dayDiff < 7) return DAY_MONTH.format(date).replace('.', '');
  return SHORT_DATE.format(date);
}

export function formatDayLabel(value: string | Date | null | undefined, now: Date = new Date()): string {
  const date = toDate(value);
  if (!date) return '';
  const dayDiff = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (dayDiff === 0) return 'Hoje';
  if (dayDiff === 1) return 'Ontem';
  return FULL_DATE.format(date);
}

export function formatCurrency(value: number | null | undefined, exact = false): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return exact ? CURRENCY_EXACT.format(value) : CURRENCY.format(value);
}

/** Valores grandes em formato compacto: R$ 1,9 mi · R$ 245 mil. */
export function formatCompactCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 1_000_000) {
    return `R$ ${(value / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  }
  if (Math.abs(value) >= 10_000) {
    return `R$ ${(value / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} mil`;
  }
  return CURRENCY.format(value);
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return value.toLocaleString('pt-BR');
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}

/** Converte segundos em "2h 05min", "4min 12s" ou "38s". */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '—';
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) {
    const rest = total % 60;
    return rest > 0 ? `${minutes}min ${rest}s` : `${minutes}min`;
  }
  const hours = Math.floor(minutes / 60);
  const restMin = minutes % 60;
  if (hours < 24) return `${hours}h ${String(restMin).padStart(2, '0')}min`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}

export function initials(name: string | null | undefined): string {
  const parts = (name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function firstName(name: string | null | undefined): string {
  return (name ?? '').trim().split(/\s+/)[0] ?? '';
}

/** Formata telefone brasileiro: (11) 98765-4321 · +55 (11) 98765-4321. */
export function formatPhone(raw: string | null | undefined): string {
  if (!raw) return '—';
  let digits = raw.replace(/\D/g, '');
  let prefix = '';
  if (digits.startsWith('55') && digits.length > 11) {
    prefix = '+55 ';
    digits = digits.slice(2);
  }
  if (digits.length === 11) return `${prefix}(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  if (digits.length === 10) return `${prefix}(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `${prefix}${raw}`;
}

export function formatCep(raw: string | null | undefined): string {
  if (!raw) return '—';
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 8) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return raw;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Valor para <input type="datetime-local"> a partir de uma data. */
export function toDateTimeLocal(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Converte o valor de <input type="datetime-local"> (hora local) para ISO. */
export function fromDateTimeLocal(value: string): string {
  return new Date(value).toISOString();
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

export function isSameDay(a: string | Date, b: string | Date): boolean {
  const da = toDate(a);
  const db = toDate(b);
  if (!da || !db) return false;
  return startOfDay(da) === startOfDay(db);
}
