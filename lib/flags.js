// Feature flags. Everything that touches money or real data starts OFF.
// Read them in one place so the UI can say plainly what is not enabled yet.
export function getFlags() {
  return {
    // Accepting inbound credit events (SMS/notification derived or webhook).
    intakeEnabled: process.env.ENABLE_INTAKE === '1',
    // Turning a provisional match into a confirmed, money-counting payment.
    settlementEnabled: process.env.ENABLE_SETTLEMENT === '1',
    // Local-only synthetic event generator, never exposed publicly by default.
    sandboxSimulator: process.env.ENABLE_SANDBOX_SIMULATOR === '1',
    // Outbound fulfilment trigger (webhook to a merchant system).
    fulfilmentEnabled: process.env.ENABLE_FULFILMENT === '1',
  };
}

export const FLAG_LABELS = {
  intakeEnabled: 'استقبال أحداث دفع حقيقية',
  settlementEnabled: 'تأكيد الدفع وإضافة الرصيد',
  sandboxSimulator: 'مولّد أحداث تجريبية محلي',
  fulfilmentEnabled: 'تنفيذ الطلب تلقائيًا عند التأكيد',
};
