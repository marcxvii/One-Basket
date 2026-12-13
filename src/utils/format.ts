export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function formatCny(value: number, fractionDigits = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('zh-CN', {
    style: 'currency',
    currency: 'CNY',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(safe);
}

export function formatSignedCny(value: number, fractionDigits = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe > 0 ? '+' : '';
  return `${sign}${formatCny(safe, fractionDigits)}`;
}

export function formatPercent(ratio: number, isAlreadyPercent = false, digits = 2): string {
  const safe = Number.isFinite(ratio) ? ratio : 0;
  const pct = isAlreadyPercent ? safe : safe * 100;
  return `${pct.toFixed(digits)}%`;
}

export function formatSignedPercent(ratio: number, isAlreadyPercent = false, digits = 2): string {
  const safe = Number.isFinite(ratio) ? ratio : 0;
  const pct = isAlreadyPercent ? safe : safe * 100;
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(digits)}%`;
}

export function formatNumber(value: number, maxDigits = 4): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('zh-CN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDigits,
  }).format(safe);
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
