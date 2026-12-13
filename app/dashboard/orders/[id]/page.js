import { notFound, redirect } from 'next/navigation';
import { currentSession } from '../../../../lib/auth';
import { getOrder, listDestinations } from '../../../../lib/db';
import { remaining, sumConfirmed, sumProvisional } from '../../../../lib/engine';
import { getFlags } from '../../../../lib/flags';
import { STATUS_LABELS, CREDIT_LABELS, egp, when } from '../../../../lib/format';

export default async function OrderPage({ params }) {
  const session = await currentSession();
  if (!session) redirect('/login');
  const { id } = await params;
  const order = getOrder(session.merchantId, id);
  if (!order) notFound();
  const flags = getFlags();
  const dest = listDestinations(session.merchantId).find((d) => d.id === order.destinationId);
  const st = STATUS_LABELS[order.status] || { text: order.status, cls: '' };
  const credits = [...(order.provisionalCredits || []), ...(order.confirmedCredits || [])];

  return (
    <div>
      <a className="muted" href="/dashboard">→ رجوع للوحة</a>
      <h1 style={{ marginTop: 10 }}>طلب {order.id}</h1>
      <div className="row">
        <span className={`pill ${st.cls}`}>{st.text}</span>
        <span className="muted">أُنشئ {when(order.createdAt)}</span>
      </div>

      <div className="grid g3" style={{ marginTop: 16 }}>
        <div className="stat">المبلغ المطلوب<b>{egp(order.amountEgp)}</b></div>
        <div className="stat">الكسر المميز<b>{String(order.uniqueCents).padStart(2, '0')}</b></div>
        <div className="stat">الإجمالي المطلوب<b>{egp(order.expectedTotal)}</b></div>
      </div>

      <div className="grid g2" style={{ marginTop: 18 }}>
        <div className="card">
          <h2>بيانات الطلب</h2>
          <table>
            <tbody>
              <tr><th>المرجع</th><td>{order.ref}</td></tr>
              <tr><th>محفظة الاستلام</th><td>{dest ? dest.label : '-'}</td></tr>
              <tr><th>مؤكد</th><td>{egp(sumConfirmed(order))}</td></tr>
              <tr><th>مبدئي</th><td>{egp(sumProvisional(order))}</td></tr>
              <tr><th>المتبقي</th><td>{egp(remaining(order))}</td></tr>
              <tr><th>ملاحظات</th><td>{order.flags && order.flags.length ? order.flags.join(' · ') : 'لا شيء'}</td></tr>
            </tbody>
          </table>
        </div>
        <div className="card">
          <h2>ما يظهر للعميل</h2>
          <p className="muted">
            صفحة الدفع تعرض المبلغ والمرجع فقط، وتطلب تحويلًا من تطبيق محفظته. لا تُجمع أي
            بيانات بنكية ولا كلمة سر، ولا يوجد تحصيل من البوابة.
          </p>
          <p className="muted">
            رابط الدفع للعميل:{' '}
            <a href={`/pay/${order.publicToken}`}>
              <code>/pay/{order.publicToken}</code>
            </a>
          </p>
          <div className="note">
            {flags.settlementEnabled
              ? 'تأكيد الدفع مفعّل.'
              : 'تأكيد الدفع مقفول في هذه المرحلة: لا يوجد أي مسار يحوّل هذا الطلب إلى «مدفوع» تلقائيًا.'}
          </div>
        </div>
      </div>

      <div className="card">
        <h2>التحويلات المرتبطة</h2>
        {credits.length === 0 ? (
          <p className="muted">لا يوجد أي تحويل مرتبط بهذا الطلب بعد.</p>
        ) : (
          <table>
            <thead>
              <tr><th>المبلغ</th><th>الحالة</th><th>وقت الوصول</th><th>سبب المطابقة</th></tr>
            </thead>
            <tbody>
              {credits.map((c) => {
                const cl = CREDIT_LABELS[c.status] || { text: c.status, cls: '' };
                return (
                  <tr key={c.id}>
                    <td>{egp(c.amount)}</td>
                    <td><span className={`pill ${cl.cls}`}>{cl.text}</span></td>
                    <td className="muted">{when(c.receivedAt)}</td>
                    <td className="muted">{(c.reasons || []).join(' · ') || '-'}</td>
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
