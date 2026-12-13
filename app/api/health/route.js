import { getFlags } from '../../../lib/flags';
import { getState } from '../../../lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const state = getState();
  return Response.json({
    ok: true,
    stage: 'foundation',
    flags: getFlags(),
    merchants: state.merchants.length,
    orders: state.orders.length,
    credits: state.credits.length,
  });
}
