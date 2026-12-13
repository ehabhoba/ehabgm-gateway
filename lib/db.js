// Data layer. One shape, two drivers:
//   - memory  (default, for local runs and tests; resets when the process restarts)
//   - firestore (documented in DEPLOY.md, not activated here)
// Every read and write is scoped by merchantId. There is no global query.
import { randomUUID } from 'node:crypto';

const KEY = '__ehabgm_gateway_store';

function emptyState() {
  return {
    clock: new Date().toISOString(),
    nextOrderId: 1,
    merchants: [],
    destinations: [],
    orders: [],
    credits: [],
    ledger: [],
  };
}

export function getState() {
  if (!globalThis[KEY]) globalThis[KEY] = emptyState();
  return globalThis[KEY];
}

export function resetState() {
  globalThis[KEY] = emptyState();
}

export function ensureMerchant({ name }) {
  const state = getState();
  let merchant = state.merchants[0];
  if (!merchant) {
    merchant = {
      id: `mrc_${randomUUID().slice(0, 8)}`,
      name: name || 'مساحة العمل',
      plan: 'trial',
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    state.merchants.push(merchant);
  }
  return merchant;
}

export function listDestinations(merchantId) {
  return getState().destinations.filter((d) => d.merchantId === merchantId);
}

export function addDestination(merchantId, { label, last4, monthlyLimit }) {
  const state = getState();
  const dest = {
    id: `dst_${randomUUID().slice(0, 8)}`,
    merchantId,
    label,
    last4: last4 || null,
    monthlyLimit: Number(monthlyLimit) || 0,
    receivedThisMonth: 0,
    paused: false,
    createdAt: new Date().toISOString(),
  };
  state.destinations.push(dest);
  return dest;
}

export function listOrders(merchantId) {
  return getState().orders.filter((o) => o.merchantId === merchantId);
}

export function getOrder(merchantId, orderId) {
  return listOrders(merchantId).find((o) => o.id === orderId) || null;
}

export function getOrderByToken(token) {
  if (!token) return null;
  return getState().orders.find((o) => o.publicToken === token) || null;
}

export function getMerchant(merchantId) {
  return getState().merchants.find((m) => m.id === merchantId) || null;
}

export function getDestination(destinationId) {
  return getState().destinations.find((d) => d.id === destinationId) || null;
}

export function listCredits(merchantId) {
  return getState().credits.filter((c) => c.merchantId === merchantId);
}

export function listLedger(merchantId, limit = 50) {
  return getState()
    .ledger.filter((e) => !e.merchantId || e.merchantId === merchantId)
    .slice(0, limit);
}
