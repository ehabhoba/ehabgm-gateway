// JSON API used by the tests and by the shared-backend contract.
// Reads are scoped to the signed session; the database stays behind the server.
import { currentSession } from '../../../lib/auth';
import { getState, listOrders } from '../../../lib/db';
import { createOrder, expireStaleOrders, remaining, sumConfirmed, sumProvisional } from '../../../lib/engine';
import { getFlags } from '../../../lib/flags';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await currentSession();
  if (!session) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const state = getState();
  state.clock = new Date().toISOString();
  expireStaleOrders(state);
  const orders = listOrders(session.merchantId).map((o) => ({
    id: o.id,
    ref: o.ref,
    status: o.status,
    expectedTotal: o.expectedTotal,
    confirmed: sumConfirmed(o),
    provisional: sumProvisional(o),
    remaining: remaining(o),
    flags: o.flags || [],
  }));
  return Response.json({ orders, flags: getFlags() });
}

export async function POST(request) {
  const session = await currentSession();
  if (!session) return Response.json({ error: 'unauthorized' }, { status: 401 });
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'invalid_json' }, { status: 400 });
  }
  const state = getState();
  state.clock = new Date().toISOString();
  const result = createOrder(state, {
    merchantId: session.merchantId,
    amountEgp: Number(body.amount),
    ref: String(body.ref || ''),
    destinationId: String(body.destinationId || ''),
  });
  if (!result.ok) return Response.json(result, { status: 409 });
  return Response.json({
    order: {
      id: result.order.id,
      ref: result.order.ref,
      expectedTotal: result.order.expectedTotal,
      publicToken: result.order.publicToken,
      status: result.order.status,
    },
  }, { status: 201 });
}
