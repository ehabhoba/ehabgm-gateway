import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyEvent, createOrder, destinationCapacity, merchantSummary, remaining, expireStaleOrders, STATUS, CREDIT, money,
} from '../lib/engine.js';

function baseState(over = {}) {
  return {
    clock: '2026-12-13T08:00:00.000Z',
    nextOrderId: 1,
    destinations: [
      { id: 'd1', merchantId: 'm1', label: 'محفظة 1', monthlyLimit: 20000, receivedThisMonth: 0, paused: false },
      { id: 'd2', merchantId: 'm2', label: 'محفظة تاجر آخر', monthlyLimit: 5000, receivedThisMonth: 0, paused: false },
    ],
    orders: [],
    credits: [],
    ledger: [],
    ...over,
  };
}

let seq = 0;
function credit(over = {}) {
  seq += 1;
  return {
    id: `c${seq}`, idempotencyKey: `k${seq}`, merchantId: 'm1', destinationId: 'd1',
    amount: 350.17, senderRef: 'payer-1', reference: 'INV-1', kind: 'credit',
    occurredAt: '2026-12-13T07:59:00.000Z', receivedAt: '2026-12-13T08:00:00.000Z',
    signatureValid: true, ...over,
  };
}

function order(state, over = {}) {
  const r = createOrder(state, { merchantId: 'm1', amountEgp: 350, ref: 'INV-1', destinationId: 'd1', ...over });
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.order;
}

test('an exact match with a reference is provisional, never paid', () => {
  const s = baseState();
  const o = order(s);
  o.expectedTotal = 350.17;
  const res = applyEvent(s, credit());
  assert.equal(res.status, CREDIT.PROVISIONAL);
  assert.equal(o.status, STATUS.PROVISIONAL);
  assert.equal(merchantSummary(s, 'm1').confirmedTotal, 0);
});

test('a second, stronger source confirms and only then counts as paid', () => {
  const s = baseState();
  const o = order(s);
  o.expectedTotal = 350.17;
  const res = applyEvent(s, credit());
  const settle = applyEvent(s, {
    id: 's1', idempotencyKey: 'k-settle-1', kind: 'settlement_confirmed',
    targetCreditId: res.credit.id, signatureValid: true,
  });
  assert.equal(settle.status, CREDIT.CONFIRMED);
  assert.equal(o.status, STATUS.PAID);
  assert.equal(merchantSummary(s, 'm1').confirmedTotal, 350.17);
});

test('a duplicate delivery does not change state twice', () => {
  const s = baseState();
  const o = order(s);
  o.expectedTotal = 350.17;
  const e = credit();
  applyEvent(s, e);
  const again = applyEvent(s, { ...e });
  assert.equal(again.status, CREDIT.DUPLICATE);
  assert.equal(s.credits.length, 1);
  assert.equal(merchantSummary(s, 'm1').provisionalTotal, 350.17);
});

test('two orders with the same total are not guessed', () => {
  const s = baseState();
  const a = order(s);
  const b = order(s);
  a.expectedTotal = 350.17;
  b.expectedTotal = 350.17;
  const res = applyEvent(s, credit({ reference: null, senderRef: null, amount: 350.17 }));
  assert.equal(res.reason, 'collision');
  assert.equal(a.status, STATUS.REVIEW);
  assert.equal(b.status, STATUS.REVIEW);
  assert.equal(merchantSummary(s, 'm1').confirmedTotal, 0);
});

test('partial payments add up but stay provisional until confirmed', () => {
  const s = baseState();
  const o = order(s);
  o.expectedTotal = 350.17;
  applyEvent(s, credit({ amount: 200, reference: 'INV-1' }));
  assert.equal(remaining(o), 150.17);
  applyEvent(s, credit({ amount: 150.17, reference: 'INV-1' }));
  assert.equal(remaining(o), 0);
  assert.equal(o.status, STATUS.PROVISIONAL);
  assert.equal(merchantSummary(s, 'm1').confirmedTotal, 0);
});

test('an overpayment goes to review and is not counted as sales', () => {
  const s = baseState();
  const o = order(s);
  o.expectedTotal = 350.17;
  const res = applyEvent(s, credit({ amount: 400 }));
  assert.equal(res.reason, 'overpayment');
  assert.equal(o.status, STATUS.REVIEW);
  assert.equal(merchantSummary(s, 'm1').confirmedTotal, 0);
  assert.equal(merchantSummary(s, 'm1').provisionalTotal, 0);
});

test('a credit with no order stays unmatched and outside sales', () => {
  const s = baseState();
  order(s);
  const res = applyEvent(s, credit({ amount: 999.99, reference: 'INV-XYZ' }));
  assert.equal(res.status, CREDIT.UNMATCHED);
  const sum = merchantSummary(s, 'm1');
  assert.equal(sum.confirmedTotal, 0);
  assert.equal(sum.provisionalTotal, 0);
  assert.equal(sum.unmatchedCredits, 1);
});

test('a late credit is matched but flagged for review', () => {
  const s = baseState();
  const o = order(s);
  o.expectedTotal = 350.17;
  const res = applyEvent(s, credit({ occurredAt: '2026-12-13T06:00:00.000Z' }));
  assert.equal(res.status, CREDIT.LATE);
  assert.ok(o.flags.includes('late_credit'));
});

test('a reversal takes the money back out and flags the order', () => {
  const s = baseState();
  const o = order(s);
  o.expectedTotal = 350.17;
  const res = applyEvent(s, credit());
  applyEvent(s, {
    id: 'r1', idempotencyKey: 'k-rev-1', kind: 'reversal',
    targetCreditId: res.credit.id, signatureValid: true,
  });
  assert.equal(o.status, STATUS.REVERSED);
  assert.equal(s.destinations[0].receivedThisMonth, 0);
  assert.equal(merchantSummary(s, 'm1').provisionalTotal, 0);
});

test('a bad signature is rejected before anything else', () => {
  const s = baseState();
  const o = order(s);
  o.expectedTotal = 350.17;
  const res = applyEvent(s, credit({ signatureValid: false }));
  assert.equal(res.status, CREDIT.REJECTED);
  assert.equal(s.credits.length, 0);
  assert.equal(o.status, STATUS.AWAITING);
});

test('a credit from another tenant is rejected', () => {
  const s = baseState();
  order(s);
  const res = applyEvent(s, credit({ destinationId: 'd2' }));
  assert.equal(res.reason, 'tenant_mismatch');
});

test('a destination at its limit pauses new orders instead of rotating them', () => {
  const s = baseState();
  s.destinations[0].receivedThisMonth = 18500;
  const cap = destinationCapacity(s.destinations[0]);
  assert.equal(cap.alert, true);
  assert.equal(cap.acceptsNewOrders, true);
  const r = createOrder(s, { merchantId: 'm1', amountEgp: 300, ref: 'INV-9', destinationId: 'd1' });
  assert.equal(r.ok, true);
  s.destinations[0].receivedThisMonth = 20000;
  const blocked = createOrder(s, { merchantId: 'm1', amountEgp: 300, ref: 'INV-10', destinationId: 'd1' });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.error, 'destination_at_limit');
  assert.equal(s.orders.length, 1);
});

test('money stays at two decimals', () => {
  assert.equal(money(0.1 + 0.2), 0.3);
});

test('an unpaid order expires after its TTL and nothing else changes', () => {
  const s = baseState();
  const o = order(s);
  o.expectedTotal = 350.17;
  const later = new Date(Date.parse(o.expiresAt) + 60000).toISOString();
  const changed = expireStaleOrders(s, later);
  assert.equal(changed, 1);
  assert.equal(o.status, STATUS.EXPIRED);
  assert.equal(merchantSummary(s, 'm1').confirmedTotal, 0);
});
