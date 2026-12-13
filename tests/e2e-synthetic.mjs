// End-to-end synthetic test: mobile client -> signed intake -> server state -> merchant view.
// No real money, no real messages, no external service.
import { createHmac } from 'node:crypto';

const base = process.env.BASE || 'http://127.0.0.1:3100';
const secret = process.env.SESSION_SECRET || 'local-dev-only-secret';
const intakeSecret = process.env.INTAKE_SECRET || 's3cret-intake';
const accessCode = process.env.DASHBOARD_ACCESS_CODE || 'test-1234';

function sign(body) {
  return createHmac('sha256', intakeSecret).update(body).digest('hex');
}

function sessionCookie(merchantId) {
  const exp = Date.now() + 3600000;
  const payload = `${merchantId}.${exp}`;
  const sig = createHmac('sha256', secret).update(payload).digest('hex');
  return `gw_session=${payload}.${sig}`;
}

async function login() {
  const res = await fetch(`${base}/login`, { method: 'POST' });
  return res.status;
}

const step = (msg) => console.log('•', msg);

// 1. merchant creates an order through the JSON API (session-scoped)
const seeded = await (await fetch(`${base}/api/dev/seed`, { method: 'POST' })).json();
if (!seeded.ok) throw new Error(`seed failed: ${JSON.stringify(seeded)}`);
const merchantId = seeded.merchantId;
const destinationId = seeded.destinations?.[0]?.id;
if (!destinationId) throw new Error('no destination');
const cookie = sessionCookie(merchantId);

const created = await fetch(`${base}/api/orders`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', cookie },
  body: JSON.stringify({ amount: 350, ref: 'E2E-1', destinationId }),
});
const createdBody = await created.json();
if (created.status !== 201) throw new Error(`order create failed: ${created.status} ${JSON.stringify(createdBody)}`);
step(`order ${createdBody.order.id} created at ${createdBody.order.expectedTotal} EGP`);

// 2. the mobile client sends a signed synthetic credit for exactly that total
const event = JSON.stringify({
  id: 'evt_e2e_1',
  idempotencyKey: 'idem_e2e_1',
  merchantId,
  destinationId,
  kind: 'credit',
  amount: createdBody.order.expectedTotal,
  reference: 'E2E-1',
  senderRef: 'payer-e2e',
  occurredAt: new Date().toISOString(),
});
const intake = await fetch(`${base}/api/intake`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-gateway-signature': sign(event) },
  body: event,
});
const intakeBody = await intake.json();
if (intake.status !== 202) throw new Error(`intake failed: ${intake.status} ${JSON.stringify(intakeBody)}`);
step(`intake accepted as ${intakeBody.status}`);

// 3. duplicate delivery must not double count
const dup = await (await fetch(`${base}/api/intake`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-gateway-signature': sign(event) },
  body: event,
})).json();
if (dup.status !== 'duplicate') throw new Error(`duplicate not detected: ${JSON.stringify(dup)}`);
step('duplicate ignored');

// 4. the merchant view reflects provisional, not paid
const list = await (await fetch(`${base}/api/orders`, { headers: { cookie } })).json();
const order = list.orders.find((o) => o.id === createdBody.order.id);
if (!order) throw new Error('order missing from merchant view');
if (order.status !== 'provisional') throw new Error(`expected provisional, got ${order.status}`);
if (order.confirmed !== 0) throw new Error(`confirmed should be 0, got ${order.confirmed}`);
step(`merchant view: ${order.status}, confirmed ${order.confirmed}, remaining ${order.remaining}`);

// 5. the payer/mobile status endpoint reports the same state without a session
const status = await (await fetch(`${base}/api/order-status?token=${createdBody.order.publicToken}`)).json();
if (status.status !== 'provisional') throw new Error(`payer status mismatch: ${status.status}`);
step(`payer status endpoint: ${status.status}, remaining ${status.remaining}`);

console.log('E2E PASSED');
