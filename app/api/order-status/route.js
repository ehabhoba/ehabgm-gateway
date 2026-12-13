// Payer-side status for one order, addressed by its public token only.
// This is what the mobile client polls: the app never touches the database.
import { getDestination, getOrderByToken } from '../../../lib/db';
import { remaining, sumConfirmed, sumProvisional } from '../../../lib/engine';
import { getFlags } from '../../../lib/flags';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const token = new URL(request.url).searchParams.get('token') || '';
  const order = getOrderByToken(token);
  if (!order) return Response.json({ error: 'not_found' }, { status: 404 });
  const dest = getDestination(order.destinationId);
  return Response.json({
    id: order.id,
    ref: order.ref,
    status: order.status,
    expectedTotal: order.expectedTotal,
    confirmed: sumConfirmed(order),
    provisional: sumProvisional(order),
    remaining: remaining(order),
    destination: dest ? { label: dest.label, last4: dest.last4 } : null,
    flags: getFlags(),
  });
}
