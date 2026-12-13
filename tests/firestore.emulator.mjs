// Persistence test against the Firestore emulator.
// Phase "write" stores two merchants' data; phase "read" runs in a NEW process
// and must see the same data, which proves it survived a restart.
import { saveDestination, saveOrder, getOrderForMerchant, listOrdersForMerchant, listDestinationsForMerchant } from '../lib/firestore.js';

const phase = process.argv[2] || 'write';
const A = 'mrc_tenant_a';
const B = 'mrc_tenant_b';

if (phase === 'write') {
  await saveDestination({ id: 'dst_a1', merchantId: A, label: 'محفظة أ', monthlyLimit: 20000, receivedThisMonth: 0, paused: false });
  await saveDestination({ id: 'dst_b1', merchantId: B, label: 'محفظة ب', monthlyLimit: 5000, receivedThisMonth: 0, paused: false });
  const base = { ref: 'INV-1', status: 'awaiting_payment', provisionalCredits: [], confirmedCredits: [], flags: [] };
  await saveOrder({ ...base, id: 'ord_a1', merchantId: A, destinationId: 'dst_a1', amountEgp: 350, uniqueCents: 17, expectedTotal: 350.17 });
  await saveOrder({ ...base, id: 'ord_b1', merchantId: B, destinationId: 'dst_b1', amountEgp: 640, uniqueCents: 8, expectedTotal: 640.08 });
  // Same id written twice (retry) must not duplicate.
  await saveOrder({ ...base, id: 'ord_a1', merchantId: A, destinationId: 'dst_a1', amountEgp: 350, uniqueCents: 17, expectedTotal: 350.17 });
  console.log('WROTE ok');
} else {
  const ordersA = await listOrdersForMerchant(A);
  const destsA = await listDestinationsForMerchant(A);
  const cross = await getOrderForMerchant(A, 'ord_b1');
  const own = await getOrderForMerchant(A, 'ord_a1');
  const ordersB = await listOrdersForMerchant(B);
  console.log(JSON.stringify({
    tenantA_orders: ordersA.length,
    tenantA_destinations: destsA.length,
    tenantB_orders: ordersB.length,
    crossTenantReadBlocked: cross === null,
    ownOrderFound: own !== null,
    ownOrderTotal: own ? own.expectedTotal : null,
  }));
  if (ordersA.length !== 1 || ordersB.length !== 1 || cross !== null || !own) {
    console.error('FAILED');
    process.exit(1);
  }
  console.log('PERSISTED ok');
}
