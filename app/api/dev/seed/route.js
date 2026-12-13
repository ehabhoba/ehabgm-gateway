// Local-only sandbox seeding for the synthetic simulator.
// Requires ENABLE_SANDBOX_SIMULATOR=1. Never enable on a public deployment.
import { applyEvent, createOrder } from '../../../../lib/engine';
import { addDestination, ensureMerchant, getState, resetState } from '../../../../lib/db';
import { getFlags } from '../../../../lib/flags';

export const dynamic = 'force-dynamic';

export async function POST() {
  if (!getFlags().sandboxSimulator) {
    return Response.json({ error: 'sandbox_disabled' }, { status: 503 });
  }
  resetState();
  const state = getState();
  const merchant = ensureMerchant({ name: 'متجر تجريبي' });
  const w1 = addDestination(merchant.id, { label: 'محفظة المتجر 1', last4: '4821', monthlyLimit: 20000 });
  const w2 = addDestination(merchant.id, { label: 'محفظة المتجر 2', last4: '9033', monthlyLimit: 15000 });
  state.clock = new Date().toISOString();

  const o1 = createOrder(state, { merchantId: merchant.id, amountEgp: 350, ref: 'INV-1042', destinationId: w1.id }).order;
  createOrder(state, { merchantId: merchant.id, amountEgp: 1200, ref: 'INV-1043', destinationId: w1.id });
  const o3 = createOrder(state, { merchantId: merchant.id, amountEgp: 350, ref: 'INV-1044', destinationId: w1.id }).order;
  createOrder(state, { merchantId: merchant.id, amountEgp: 640, ref: 'INV-1045', destinationId: w2.id });

  const now = Date.now();
  const ev = (n, over) => ({
    id: `evt_s${n}`,
    idempotencyKey: `idem_s${n}`,
    merchantId: merchant.id,
    destinationId: w1.id,
    kind: 'credit',
    occurredAt: new Date(now - 60000).toISOString(),
    receivedAt: new Date().toISOString(),
    signatureValid: true,
    ...over,
  });

  applyEvent(state, ev(1, { amount: o1.expectedTotal, reference: 'INV-1042', senderRef: 'payer-a' }));
  applyEvent(state, ev(2, { amount: 275.5, reference: 'UNKNOWN-77', senderRef: 'payer-b' }));
  applyEvent(state, ev(3, { amount: o3.expectedTotal, reference: null, senderRef: null }));
  applyEvent(state, ev(4, { amount: 500, reference: 'INV-1043', senderRef: 'payer-c' }));

  return Response.json({
    ok: true,
    merchantId: merchant.id,
    orders: state.orders.length,
    credits: state.credits.length,
    destinations: [{ id: w1.id, label: w1.label }, { id: w2.id, label: w2.label }],
    note: 'بيانات تجريبية محلية فقط. لا تُستخدم على نشر عام.',
  });
}
