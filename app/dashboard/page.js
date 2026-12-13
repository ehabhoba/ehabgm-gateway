import { redirect } from 'next/navigation';
import { currentSession } from '../../lib/auth';
import { listDestinations, listLedger, listOrders, getState } from '../../lib/db';
import { destinationCapacity, merchantSummary, remaining } from '../../lib/engine';
import { getFlags, FLAG_LABELS } from '../../lib/flags';
import { STATUS_LABELS, egp, when } from '../../lib/format';
import { addDestinationAction, createOrderAction, logoutAction } from '../actions';

export default async function Dashboard({ searchParams }) {
  const session = await currentSession();
  if (!session) redirect('/login');
  const sp = (await searchParams) || {};
  const flags = getFlags();
  const merchantId = session.merchantId;
  const state = getState();
  const merchant = state.merchants.find((m) => m.id === merchantId);
  const destinations = listDestinations(merchantId);
  const orders = listOrders(merchantId);
  const summary = merchantSummary(state, merchantId);
  const ledger = listLedger(merchantId, 25);
  const openFlags = Object.entries(flags).filter(([, v]) => !v).map(([k]) => FLAG_LABELS[k]);

  return (
    <div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <h1>لوحة {merchant ? merchant.name : 'التاجر'}</h1>
          <p className="muted">مساحة عمل واحدة، وكل قراءة مقصورة على بياناتها.</p>
        </div>
        <form action={logoutAction}>
          <button className="ghost" type="submit">خروج</button>
        </form>
      </div>

      <div className="banner off">
        <b>بيانات تجريبية:</b> كل ما في هذه المساحة وهمي ومحلي، وروابط الدفع لا تطلب تحويلًا
        حقيقيًا. لا تُستخدم هذه النسخة لعرض خارجي قبل مراجعة الصفحات العامة.
      </div>
      <div className="banner off">
        <b>مقفول في هذه المرحلة:</b> {openFlags.join(' · ')}. لذلك لا تظهر هنا أي مبالغ
        مؤكدة، وأي مطابقة تبقى «مبدئيًا» حتى يُعتمد مصدر تأكيد موثوق.
      </div>

      {sp.err ? <div className="banner off">تعذّر تنفيذ العملية: {sp.err}</div> : null}
      {sp.ok ? <div className="banner">تم.</div> : null}

      <div className="grid g4">
        <div className="stat">طلبات<b>{summary.orders}</b></div>
        <div className="stat">مؤكد (ج.م)<b>{egp(summary.confirmedTotal)}</b></div>
        <div className="stat">مبدئي (ج.م)<b>{egp(summary.provisionalTotal)}</b></div>
        <div className="stat">يحتاج مراجعة<b>{summary.review + summary.unmatchedCredits}</b></div>
      </div>

      <div className="grid g2" style={{ marginTop: 18 }}>
        <div className="card">
          <h2>طلب جديد</h2>
          {destinations.length === 0 ? (
            <p className="muted">أضف محفظة استلام أولًا.</p>
          ) : (
            <form action={createOrderAction}>
              <label htmlFor="amount">المبلغ (ج.م)</label>
              <input id="amount" name="amount" type="number" step="0.01" min="1" required />
              <div style={{ height: 10 }} />
              <label htmlFor="ref">مرجع الطلب</label>
              <input id="ref" name="ref" placeholder="INV-1042" required />
              <div style={{ height: 10 }} />
              <label htmlFor="destinationId">محفظة الاستلام</label>
              <select id="destinationId" name="destinationId" required>
                {destinations.map((d) => {
                  const cap = destinationCapacity(d);
                  return (
                    <option key={d.id} value={d.id} disabled={!cap.acceptsNewOrders}>
                      {d.label}
                      {cap.full ? ' — وصلت للحد' : cap.alert ? ` — ${cap.pct}% من الحد` : ''}
                    </option>
                  );
                })}
              </select>
              <div style={{ height: 14 }} />
              <button type="submit">إنشاء طلب</button>
            </form>
          )}
          <p className="muted" style={{ marginTop: 12 }}>
            الكسر المميز هنا كسر تجريبي داخل بيانات الاختبار، ولا يُطبّق على فاتورة حقيقية ولا
            يُغيّر مبلغًا حقيقيًا. وهو تلميح للمطابقة فقط وليس إثبات دفع.
          </p>
        </div>

        <div className="card">
          <h2>محافظ الاستلام</h2>
          {destinations.length === 0 ? (
            <p className="muted">لا توجد محافظ بعد.</p>
          ) : (
            destinations.map((d) => {
              const cap = destinationCapacity(d);
              return (
                <div key={d.id} style={{ marginBottom: 16 }}>
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <b>{d.label}</b>
                    <span className="muted">
                      {egp(d.receivedThisMonth)} / {egp(d.monthlyLimit)} ج.م
                    </span>
                  </div>
                  <div className={`bar ${cap.full ? 'full' : cap.alert ? 'alert' : ''}`}>
                    <i style={{ width: `${Math.min(100, cap.pct)}%` }} />
                  </div>
                  <div className="row" style={{ marginTop: 6 }}>
                    <span className="muted">{cap.pct}% من الحد الشهري</span>
                    {cap.alert && !cap.full ? <span className="pill warn">تنبيه: اقتربت من الحد</span> : null}
                    {cap.full ? <span className="pill bad">متوقفة عن الطلبات الجديدة</span> : null}
                  </div>
                </div>
              );
            })
          )}
          <form action={addDestinationAction} style={{ marginTop: 8 }}>
            <label htmlFor="label">اسم المحفظة</label>
            <input id="label" name="label" placeholder="محفظة المتجر" required />
            <div style={{ height: 10 }} />
            <div className="grid g2">
              <div>
                <label htmlFor="last4">آخر ٤ أرقام</label>
                <input id="last4" name="last4" placeholder="1234" />
              </div>
              <div>
                <label htmlFor="monthlyLimit">الحد الشهري (ج.م)</label>
                <input id="monthlyLimit" name="monthlyLimit" type="number" min="1" required />
              </div>
            </div>
            <div style={{ height: 14 }} />
            <button type="submit" className="ghost">إضافة محفظة</button>
          </form>
        </div>
      </div>

      <div className="card">
        <h2>الطلبات</h2>
        {orders.length === 0 ? (
          <p className="muted">لا توجد طلبات بعد.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>الطلب</th>
                <th>المرجع</th>
                <th>المتوقع</th>
                <th>المتبقي</th>
                <th>الحالة</th>
                <th>أُنشئ</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const st = STATUS_LABELS[o.status] || { text: o.status, cls: '' };
                return (
                  <tr key={o.id}>
                    <td><a href={`/dashboard/orders/${o.id}`}>{o.id}</a></td>
                    <td>{o.ref}</td>
                    <td>{egp(o.expectedTotal)}</td>
                    <td>{egp(remaining(o))}</td>
                    <td><span className={`pill ${st.cls}`}>{st.text}</span></td>
                    <td className="muted">{when(o.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <h2>سجل القرارات</h2>
        {ledger.length === 0 ? (
          <p className="muted">لا قرارات بعد.</p>
        ) : (
          <table>
            <thead>
              <tr><th>الوقت</th><th>الحدث</th><th>التفاصيل</th></tr>
            </thead>
            <tbody>
              {ledger.map((e, i) => (
                <tr key={`${e.at}-${i}`}>
                  <td className="muted">{when(e.at)}</td>
                  <td>{e.type}</td>
                  <td className="muted">
                    {[e.orderId, e.eventId, e.reason].filter(Boolean).join(' · ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
