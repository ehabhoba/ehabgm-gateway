// Session gate for the merchant dashboard.
// One access code per deployment, signed into an HttpOnly cookie.
// Production path is Firebase Authentication (see DEPLOY.md); this gate exists
// so a deployed shell is not wide open while that is wired.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

const COOKIE = 'gw_session';
const secret = () => process.env.SESSION_SECRET || 'local-dev-only-secret';

function sign(value) {
  return createHmac('sha256', secret()).update(value).digest('hex');
}

export function issueToken(merchantId, days = 7) {
  const exp = Date.now() + days * 86400000;
  const body = `${merchantId}.${exp}`;
  return `${body}.${sign(body)}`;
}

export function verifyToken(token) {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [merchantId, exp, sig] = parts;
  const expected = sign(`${merchantId}.${exp}`);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (Number(exp) < Date.now()) return null;
  return { merchantId };
}

export async function currentSession() {
  const jar = await cookies();
  return verifyToken(jar.get(COOKIE)?.value);
}

export function checkAccessCode(code) {
  const expected = process.env.DASHBOARD_ACCESS_CODE;
  if (!expected) return false;
  const a = Buffer.from(String(code || ''));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const SESSION_COOKIE = COOKIE;
