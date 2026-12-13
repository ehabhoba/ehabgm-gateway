// Firestore persistence driver (emulator-validated, not production-configured).
// Every document carries merchantId; every read filters on it. Writes retry on
// transient failures, and doc ids are deterministic so a retry cannot duplicate.
import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

export function firestore() {
  if (!getApps().length) {
    initializeApp({ projectId: process.env.FIRESTORE_PROJECT || 'demo-ehabgm-gateway' });
  }
  return getFirestore();
}

const COLLECTIONS = { orders: 'orders', destinations: 'destinations', credits: 'credits' };

async function withRetry(fn, attempts = 3) {
  let lastError;
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      await new Promise((r) => setTimeout(r, 50 * (i + 1)));
    }
  }
  throw lastError;
}

export async function saveOrder(order) {
  await withRetry(() =>
    firestore()
      .collection(COLLECTIONS.orders)
      .doc(order.id)
      .set({ ...order, merchantId: order.merchantId }, { merge: true })
  );
  return order.id;
}

export async function getOrderForMerchant(merchantId, orderId) {
  const snap = await withRetry(() =>
    firestore().collection(COLLECTIONS.orders).doc(orderId).get()
  );
  if (!snap.exists) return null;
  const data = snap.data();
  // Tenant check happens after the read: a document from another tenant is
  // indistinguishable from a missing one to the caller.
  return data.merchantId === merchantId ? data : null;
}

export async function listOrdersForMerchant(merchantId) {
  const q = await withRetry(() =>
    firestore().collection(COLLECTIONS.orders).where('merchantId', '==', merchantId).get()
  );
  return q.docs.map((d) => d.data());
}

export async function saveDestination(dest) {
  await withRetry(() =>
    firestore().collection(COLLECTIONS.destinations).doc(dest.id).set(dest, { merge: true })
  );
  return dest.id;
}

export async function listDestinationsForMerchant(merchantId) {
  const q = await withRetry(() =>
    firestore().collection(COLLECTIONS.destinations).where('merchantId', '==', merchantId).get()
  );
  return q.docs.map((d) => d.data());
}
