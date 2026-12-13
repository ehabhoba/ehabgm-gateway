import { redirect } from 'next/navigation';
import { currentSession } from '../../../lib/auth';
import { listCredits, listOrders } from '../../../lib/db';
import { STATUS_LABELS, CREDIT_LABELS, egp, when } from '../../../lib/format';
import { getFlags } from '../../../lib/flags';

export default async function Review() {
  const session = await currentSession();
  if (!session) redirect('/login');
  const flags = getFlags();
  const orders = listOrders(session.merchantId).filter((o) =>
    ['review', 'reversed_simulated'].includes(o.status)
  );
  const credits = listCredits(session.merchantId).filter((c) => c.status === 'unmatched');

  return (
    <div>
      <h1>قائمة المراجعة</h1>
      <p className="muted">
        كل ما لم يُثبت بعد. لا يدخل أي منها في المبيعات، ولا تُعدّل الحالة تلقائيًا.
      </p>
      <div className="banner off">
        التأكيد اليدوي {flags.settlementEnabled ? 'مفعّل' : 'مقفول'} — القرار يحتاج مصدر
        تحقق معتمد قبل تفعيله.
      </div>

      <div className="card">
        <h2>طلبات تحتاج مراجعة ({orders.length})</h2>
        {orders.length === 0 ? (
          <p className="muted">لا شيء.</p>
        ) : (
          <table>
            <thead><tr><th>الطلب</th><th>المرجع</th><th>الحالة</th><th>السبب</th></tr></thead>
            <tbody>
              {orders.map((o) => {
                const st = STATUS_LABELS[o.status] || { text: o.status, cls: '' };
                return (
                  <tr key={o.id}>
                    <td><a href={`/dashboard/orders/${o.id}`}>{o.id}</a></td>
                    <td>{o.ref}</td>
                    <td><span className={`pill ${st.cls}`}>{st.text}</span></td>
                    <td className="muted">{(o.flags || []).join(' · ') || '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <h2>تحويلات غير مطابقة ({credits.length})</h2>
        {credits.length === 0 ? (
          <p className="muted">لا شيء.</p>
        ) : (
          <table>
            <thead><tr><th>المبلغ</th><th>المرجع</th><th>الحالة والسبب</th><th>الوصول</th></tr></thead>
            <tbody>
              {credits.map((c) => {
                const cl = CREDIT_LABELS[c.status] || { text: c.status, cls: '' };
                return (
                  <tr key={c.id}>
                    <td>{egp(c.amount)}</td>
                    <td>{c.reference || '-'}</td>
                    <td className="muted">
                      <div className="row" style={{ gap: 8 }}>
                        <span className={`pill ${cl.cls}`}>{cl.text}</span>
                        <span>{(c.reasons || []).join(' · ')}</span>
                      </div>
                    </td>
                    <td className="muted">{when(c.receivedAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
