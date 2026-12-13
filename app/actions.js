'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { checkAccessCode, currentSession, issueToken, SESSION_COOKIE } from '../lib/auth';
import { addDestination, ensureMerchant, getState } from '../lib/db';
import { applyEvent, createOrder } from '../lib/engine';
import { getFlags } from '../lib/flags';

export async function loginAction(formData) {
  const code = String(formData.get('code') || '');
  if (!checkAccessCode(code)) redirect('/login?error=1');
  const merchant = ensureMerchant({ name: process.env.MERCHANT_NAME });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, issueToken(merchant.id), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 7 * 86400,
  });
  redirect('/dashboard');
}

export async function logoutAction() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect('/');
}

export async function addDestinationAction(formData) {
  const session = await currentSession();
  if (!session) redirect('/login');
  const label = String(formData.get('label') || '').trim();
  const last4 = String(formData.get('last4') || '').trim();
  const limit = Number(formData.get('monthlyLimit') || 0);
  if (!label || !(limit > 0)) redirect('/dashboard?err=destination_invalid');
  addDestination(session.merchantId, { label, last4, monthlyLimit: limit });
  revalidatePath('/dashboard');
  redirect('/dashboard?ok=destination_added');
}

export async function createOrderAction(formData) {
  const session = await currentSession();
  if (!session) redirect('/login');
  const state = getState();
  state.clock = new Date().toISOString();
  const amount = Number(formData.get('amount'));
  const ref = String(formData.get('ref') || '').trim();
  const destinationId = String(formData.get('destinationId') || '');
  if (!(amount > 0) || !ref || !destinationId) redirect('/dashboard?err=order_invalid');
  const result = createOrder(state, {
    merchantId: session.merchantId,
    amountEgp: amount,
    ref,
    destinationId,
  });
  if (!result.ok) redirect(`/dashboard?err=${result.error}`);
  revalidatePath('/dashboard');
  redirect(`/dashboard/orders/${result.order.id}`);
}

// Manual confirmation of a provisional credit. Only possible when the
// settlement flag is on; otherwise it refuses and changes nothing.
export async function confirmCreditAction(formData) {
  const session = await currentSession();
  if (!session) redirect('/login');
  if (!getFlags().settlementEnabled) redirect('/dashboard/review?err=settlement_disabled');
  const creditId = String(formData.get('creditId') || '');
  const state = getState();
  state.clock = new Date().toISOString();
  const credit = state.credits.find(
    (c) => c.id === creditId && c.merchantId === session.merchantId
  );
  if (!credit) redirect('/dashboard/review?err=credit_not_found');
  applyEvent(state, {
    id: `manual_${Date.now()}`,
    idempotencyKey: `manual_${creditId}`,
    kind: 'settlement_confirmed',
    targetCreditId: creditId,
    signatureValid: true,
  });
  state.ledger.unshift({
    at: state.clock,
    type: 'manual_confirmation',
    merchantId: session.merchantId,
    eventId: creditId,
    reason: 'merchant_review',
  });
  revalidatePath('/dashboard/review');
  redirect('/dashboard/review?ok=confirmed');
}
