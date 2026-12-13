export const STATUS_LABELS = {
  awaiting_payment: { text: 'بانتظار الدفع', cls: '' },
  provisional: { text: 'مطابق مبدئيًا', cls: 'warn' },
  paid_simulated: { text: 'مدفوع', cls: 'ok' },
  review: { text: 'يحتاج مراجعة', cls: 'bad' },
  expired: { text: 'منتهي', cls: '' },
  reversed_simulated: { text: 'اترجّع', cls: 'bad' },
};

export const CREDIT_LABELS = {
  unmatched: { text: 'غير مطابق', cls: 'warn' },
  provisional: { text: 'مبدئي', cls: 'warn' },
  confirmed: { text: 'مؤكد', cls: 'ok' },
  duplicate: { text: 'مكرر', cls: '' },
  reversal: { text: 'مرتجع', cls: 'bad' },
  late: { text: 'متأخر', cls: 'warn' },
  rejected: { text: 'مرفوض', cls: 'bad' },
};

export function egp(value) {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

export function when(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return new Intl.DateTimeFormat('ar-EG', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Africa/Cairo',
  }).format(d);
}
