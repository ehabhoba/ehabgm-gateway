// CSV export of orders and the decision log for the signed-in merchant.
import { currentSession } from '../../../lib/auth';
import { listLedger, listOrders } from '../../../lib/db';
import { remaining, sumConfirmed, sumProvisional } from '../../../lib/engine';

export const dynamic = 'force-dynamic';

function csvCell(v) {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET() {
  const session = await currentSession();
  if (!session) return new Response('unauthorized', { status: 401 });
  const rows = [['section', 'id', 'ref_or_type', 'status', 'expected', 'confirmed', 'provisional', 'remaining', 'at']];
  for (const o of listOrders(session.merchantId)) {
    rows.push([
      'order', o.id, o.ref, o.status, o.expectedTotal,
      sumConfirmed(o), sumProvisional(o), remaining(o), o.createdAt,
    ]);
  }
  for (const e of listLedger(session.merchantId, 500)) {
    rows.push(['ledger', e.orderId || e.eventId || '', e.type, '', '', '', '', '', e.at]);
  }
  const body = rows.map((r) => r.map(csvCell).join(',')).join('\n');
  return new Response(body, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="ehabgm-gateway.csv"',
    },
  });
}
