// Signed intake endpoint for inbound credit events.
// Disabled unless ENABLE_INTAKE=1. Even when enabled it only records events and
// runs the matcher: it never moves money and never confirms a payment on its own.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { applyEvent } from '../../../lib/engine';
import { getState } from '../../../lib/db';
import { getFlags } from '../../../lib/flags';

export const dynamic = 'force-dynamic';

function validSignature(raw, header) {
  const secret = process.env.INTAKE_SECRET;
  if (!secret || !header) return false;
  const expected = createHmac('sha256', secret).update(raw).digest('hex');
  const a = Buffer.from(String(header));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request) {
  const flags = getFlags();
  if (!flags.intakeEnabled) {
    return Response.json(
      { error: 'intake_disabled', detail: 'استقبال الأحداث مقفول في هذه المرحلة.' },
      { status: 503 }
    );
  }
  const raw = await request.text();
  if (!validSignature(raw, request.headers.get('x-gateway-signature'))) {
    return Response.json({ error: 'signature_invalid' }, { status: 401 });
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: 'invalid_json' }, { status: 400 });
  }
  if (body.kind === 'settlement_confirmed' && !flags.settlementEnabled) {
    return Response.json({ error: 'settlement_disabled' }, { status: 503 });
  }
  const state = getState();
  state.clock = new Date().toISOString();
  const event = {
    ...body,
    id: body.id || `evt_${Date.now()}`,
    idempotencyKey:
      body.idempotencyKey || request.headers.get('x-idempotency-key') || `idem_${Date.now()}`,
    receivedAt: state.clock,
    signatureValid: true,
  };
  const result = applyEvent(state, event);
  return Response.json(result, { status: result.accepted ? 202 : 200 });
}
