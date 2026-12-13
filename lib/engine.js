// Ehabgm Gateway - matching engine (synthetic only).
// Pure functions: no I/O, no real money, no network. Deterministic.
//
// State model (all synthetic):
//   destinations[]  merchant wallets with a monthly receiving limit
//   orders[]        demo orders the payer can "pay" in the sandbox
//   credits[]       inbound credit events fed by the simulator or the Android test client
//   ledger[]        append-only audit trail of every decision

import { randomUUID } from 'node:crypto';

export const STATUS = {
  AWAITING: 'awaiting_payment',
  PROVISIONAL: 'provisional',   // مطابق مبدئيًا - hint only, never counts as paid
  PAID: 'paid_simulated',       // مدفوع (محاكاة) - needs a second, stronger source
  REVIEW: 'review',             // needs a human look
  EXPIRED: 'expired',
  REVERSED: 'reversed_simulated',
};

export const CREDIT = {
  UNMATCHED: 'unmatched',
  PROVISIONAL: 'provisional',
  CONFIRMED: 'confirmed',
  DUPLICATE: 'duplicate',
  REVERSAL: 'reversal',
  LATE: 'late',
  REJECTED: 'rejected',
};

const LATE_AFTER_MS = 30 * 60 * 1000;      // credit older than 30 min is "late"
export const ORDER_TTL_MS = 48 * 60 * 60 * 1000; // unpaid orders expire after 48h
const CAPACITY_ALERT_PCT = 90;             // alert at 90% of the monthly limit
const EPS = 0.001;

export function money(n) {
  return Math.round(Number(n) * 100) / 100;
}

export function sumConfirmed(order) {
  return money((order.confirmedCredits || []).reduce((a, c) => a + c.amount, 0));
}

export function sumProvisional(order) {
  return money((order.provisionalCredits || []).reduce((a, c) => a + c.amount, 0));
}

export function remaining(order) {
  return money(order.expectedTotal - sumConfirmed(order) - sumProvisional(order));
}

function byId(list, id) {
  return list.find((x) => x.id === id) || null;
}

function log(state, entry) {
  state.ledger.unshift({ at: state.clock, ...entry });
  state.ledger = state.ledger.slice(0, 400);
}

export function destinationCapacity(dest) {
  const pct = dest.monthlyLimit > 0 ? (dest.receivedThisMonth / dest.monthlyLimit) * 100 : 100;
  return {
    pct: Math.round(pct * 10) / 10,
    alert: pct >= CAPACITY_ALERT_PCT,
    full: pct >= 100,
    // A full destination is paused for new orders. We never rotate a customer
    // to another wallet to stay under a limit.
    acceptsNewOrders: !dest.paused && pct < 100,
  };
}

// Attribution score. A distinctive total is a hint, never proof.
function score(order, credit) {
  const reasons = [];
  let points = 0;
  const exactTotal = Math.abs(credit.amount - order.expectedTotal) < EPS;
  const exactRemaining = Math.abs(credit.amount - remaining(order)) < EPS;
  const refMatch = !!credit.reference && credit.reference.trim() === order.ref.trim();
  const senderMatch = !!credit.senderRef && !!order.payerRef && credit.senderRef === order.payerRef;

  if (exactTotal) { points += 3; reasons.push('total_exact'); }
  if (refMatch) { points += 4; reasons.push('reference'); }
  if (senderMatch) { points += 2; reasons.push('sender'); }
  if (exactRemaining && !exactTotal) { points += 2; reasons.push('partial_remaining'); }

  const uniqueAttribution = refMatch || (exactTotal && senderMatch) || (exactRemaining && refMatch);
  return { points, reasons, exactTotal, exactRemaining, refMatch, senderMatch, uniqueAttribution };
}

function candidatesFor(state, credit) {
  return state.orders
    .filter((o) => o.merchantId === credit.merchantId)
    .filter((o) => [STATUS.AWAITING, STATUS.PROVISIONAL, STATUS.REVIEW].includes(o.status))
    .filter((o) => o.destinationId === credit.destinationId)
    .map((o) => ({ order: o, ...score(o, credit) }))
    .sort((a, b) => b.points - a.points);
}

// Apply a synthetic credit event.
// event: {id, idempotencyKey, merchantId, destinationId, amount, senderRef, senderName,
//         reference, occurredAt (ISO), kind: 'credit' | 'reversal' | 'settlement_confirmed',
//         targetCreditId (for reversal / settlement), signatureValid}
export function applyEvent(state, event) {
  state.clock = state.clock || new Date().toISOString();

  if (!event.signatureValid) {
    log(state, { type: 'rejected_signature', eventId: event.id, amount: event.amount });
    return { accepted: false, status: CREDIT.REJECTED, reason: 'signature_invalid' };
  }

  if (state.credits.some((c) => c.idempotencyKey === event.idempotencyKey)) {
    log(state, { type: 'duplicate', idempotencyKey: event.idempotencyKey });
    return { accepted: false, status: CREDIT.DUPLICATE, reason: 'idempotency_key_seen' };
  }

  if (event.kind === 'reversal') return applyReversal(state, event);
  if (event.kind === 'settlement_confirmed') return applySettlement(state, event);

  const credit = {
    id: event.id,
    idempotencyKey: event.idempotencyKey,
    merchantId: event.merchantId,
    destinationId: event.destinationId,
    amount: money(event.amount),
    senderRef: event.senderRef || null,
    senderName: event.senderName || null,
    reference: event.reference || null,
    occurredAt: event.occurredAt,
    receivedAt: event.receivedAt || state.clock,
    status: CREDIT.UNMATCHED,
    orderId: null,
    reasons: [],
    late: false,
  };

  const dest = byId(state.destinations, credit.destinationId);
  if (!dest || dest.merchantId !== credit.merchantId) {
    credit.status = CREDIT.REJECTED;
    state.credits.unshift(credit);
    log(state, { type: 'rejected_tenant', eventId: credit.id, merchantId: credit.merchantId });
    return { accepted: false, status: CREDIT.REJECTED, reason: 'tenant_mismatch' };
  }

  const late = Date.parse(credit.receivedAt) - Date.parse(credit.occurredAt) > LATE_AFTER_MS;
  credit.late = late;

  const ranked = candidatesFor(state, credit);
  const top = ranked[0];
  const tie = ranked[1] && top && ranked[1].points === top.points && top.points > 0;

  if (!top || top.points === 0) {
    // Unmatched credit: kept in its own bucket, never counted in sales,
    // never labelled as a personal transfer.
    credit.status = CREDIT.UNMATCHED;
    state.credits.unshift(credit);
    log(state, { type: 'unmatched', eventId: credit.id, amount: credit.amount });
    return { accepted: true, status: CREDIT.UNMATCHED, credit };
  }

  if (tie) {
    credit.status = CREDIT.UNMATCHED;
    credit.reasons = ['ambiguous_collision'];
    state.credits.unshift(credit);
    for (const c of ranked.filter((r) => r.points === top.points)) {
      c.order.status = STATUS.REVIEW;
      c.order.flags = [...new Set([...(c.order.flags || []), 'collision_needs_review'])];
    }
    log(state, { type: 'collision', eventId: credit.id, amount: credit.amount });
    return { accepted: true, status: CREDIT.UNMATCHED, reason: 'collision', credit };
  }

  const order = top.order;
  credit.orderId = order.id;
  credit.reasons = top.reasons;

  const overpay = money(credit.amount - remaining(order)) > EPS;
  if (overpay) {
    order.status = STATUS.REVIEW;
    order.flags = [...new Set([...(order.flags || []), 'overpayment'])];
    credit.status = CREDIT.UNMATCHED;
    credit.reasons = [...top.reasons, 'overpayment'];
    state.credits.unshift(credit);
    log(state, { type: 'overpayment', eventId: credit.id, orderId: order.id });
    return { accepted: true, status: CREDIT.UNMATCHED, reason: 'overpayment', credit };
  }

  if (!top.uniqueAttribution) {
    // Amount looks right but nothing uniquely ties it to this order.
    order.status = STATUS.REVIEW;
    order.flags = [...new Set([...(order.flags || []), 'weak_attribution'])];
    credit.status = CREDIT.UNMATCHED;
    credit.reasons = [...top.reasons, 'weak_attribution'];
    state.credits.unshift(credit);
    log(state, { type: 'weak_attribution', eventId: credit.id, orderId: order.id });
    return { accepted: true, status: CREDIT.UNMATCHED, reason: 'weak_attribution', credit };
  }

  // Strong enough to show as "provisional". Never paid on its own.
  credit.status = late ? CREDIT.LATE : CREDIT.PROVISIONAL;
  order.provisionalCredits = [...(order.provisionalCredits || []), credit];
  if (order.status === STATUS.AWAITING) order.status = STATUS.PROVISIONAL;
  if (late) {
    order.flags = [...new Set([...(order.flags || []), 'late_credit'])];
  }
  if (Math.abs(remaining(order)) < EPS) {
    order.fullyProvisioned = true;
  }
  state.credits.unshift(credit);
  dest.receivedThisMonth = money(dest.receivedThisMonth + credit.amount);
  log(state, { type: 'provisional', eventId: credit.id, orderId: order.id, reasons: credit.reasons });
  return { accepted: true, status: credit.status, credit, orderId: order.id };
}

// A second, stronger source. In the sandbox this is a separate "settlement"
// message; it is the only path that turns money into a confirmed paid state.
function applySettlement(state, event) {
  const credit = state.credits.find((c) => c.id === event.targetCreditId);
  if (!credit) {
    log(state, { type: 'settlement_unknown_credit', eventId: event.id });
    return { accepted: false, status: CREDIT.REJECTED, reason: 'unknown_credit' };
  }
  const order = byId(state.orders, credit.orderId);
  if (!order) {
    return { accepted: false, status: CREDIT.REJECTED, reason: 'unknown_order' };
  }
  credit.status = CREDIT.CONFIRMED;
  order.provisionalCredits = (order.provisionalCredits || []).filter((c) => c.id !== credit.id);
  order.confirmedCredits = [...(order.confirmedCredits || []), credit];
  if (Math.abs(remaining(order)) < EPS) {
    order.status = STATUS.PAID;
    order.flags = (order.flags || []).filter((f) => f !== 'late_credit');
  } else {
    order.status = STATUS.PROVISIONAL;
  }
  log(state, { type: 'confirmed', eventId: credit.id, orderId: order.id });
  return { accepted: true, status: CREDIT.CONFIRMED, orderId: order.id };
}

function applyReversal(state, event) {
  const credit = state.credits.find((c) => c.id === event.targetCreditId);
  if (!credit) {
    log(state, { type: 'reversal_unknown_credit', eventId: event.id });
    return { accepted: false, status: CREDIT.REJECTED, reason: 'unknown_credit' };
  }
  const order = credit.orderId ? byId(state.orders, credit.orderId) : null;
  credit.status = CREDIT.REVERSAL;
  const dest = byId(state.destinations, credit.destinationId);
  if (dest) dest.receivedThisMonth = money(Math.max(0, dest.receivedThisMonth - credit.amount));
  if (order) {
    order.provisionalCredits = (order.provisionalCredits || []).filter((c) => c.id !== credit.id);
    order.confirmedCredits = (order.confirmedCredits || []).filter((c) => c.id !== credit.id);
    order.status = STATUS.REVERSED;
    order.flags = [...new Set([...(order.flags || []), 'reversed_needs_review'])];
  }
  log(state, { type: 'reversal', eventId: credit.id, orderId: order ? order.id : null });
  return { accepted: true, status: CREDIT.REVERSAL, orderId: order ? order.id : null };
}

export function createOrder(state, { merchantId, amountEgp, ref, destinationId }) {
  const dest = byId(state.destinations, destinationId);
  if (!dest) return { ok: false, error: 'unknown_destination' };
  if (dest.merchantId !== merchantId) return { ok: false, error: 'tenant_mismatch' };
  const cap = destinationCapacity(dest);
  if (!cap.acceptsNewOrders) {
    return {
      ok: false,
      error: dest.paused ? 'destination_paused' : 'destination_at_limit',
      capacity: cap,
    };
  }
  const cents = 1 + Math.floor(Math.random() * 97); // distinctive total, a hint only
  const amount = money(amountEgp);
  const order = {
    id: `ord_${state.nextOrderId++}`,
    publicToken: `pt_${randomUUID().replace(/-/g, '').slice(0, 24)}`,
    merchantId,
    destinationId,
    ref,
    amountEgp: amount,
    uniqueCents: cents,
    expectedTotal: money(amount + cents / 100),
    status: STATUS.AWAITING,
    createdAt: state.clock,
    expiresAt: new Date(Date.parse(state.clock) + ORDER_TTL_MS).toISOString(),
    provisionalCredits: [],
    confirmedCredits: [],
    flags: [],
  };
  state.orders.unshift(order);
  log(state, { type: 'order_created', orderId: order.id, expectedTotal: order.expectedTotal });
  return { ok: true, order };
}

// Unpaid orders past their TTL are expired. Never touches paid or review states.
export function expireStaleOrders(state, now = state.clock) {
  const t = Date.parse(now);
  let changed = 0;
  for (const o of state.orders) {
    if (o.status !== STATUS.AWAITING) continue;
    if (Date.parse(o.expiresAt) > t) continue;
    o.status = STATUS.EXPIRED;
    changed += 1;
    log(state, { type: 'expired', orderId: o.id });
  }
  return changed;
}

export function merchantSummary(state, merchantId) {
  const orders = state.orders.filter((o) => o.merchantId === merchantId);
  const confirmed = orders.reduce((a, o) => a + sumConfirmed(o), 0);
  const provisional = orders.reduce((a, o) => a + sumProvisional(o), 0);
  return {
    orders: orders.length,
    confirmedTotal: money(confirmed),
    provisionalTotal: money(provisional),
    awaiting: orders.filter((o) => o.status === STATUS.AWAITING).length,
    review: orders.filter((o) => o.status === STATUS.REVIEW).length,
    unmatchedCredits: state.credits.filter(
      (c) => c.merchantId === merchantId && c.status === CREDIT.UNMATCHED
    ).length,
  };
}
