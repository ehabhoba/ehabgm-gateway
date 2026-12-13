import { notFound } from 'next/navigation';
import { getDestination, getMerchant, getOrderByToken } from '../../../lib/db';
import { egp } from '../../../lib/format';
import { getFlags } from '../../../lib/flags';
import { isDemo } from '../../../lib/demo';

export const metadata = {
  title: 'دفع طلب',
  robots: { index: false, follow: false },
};

const PAY_STATUS = {
  awaiting_payment: 'لم يصل تحويل بعد',
  provisional: 'وصل تحويل مطابق مبدئيًا، وفي انتظار المراجعة',
  paid_simulated: 'تم تأكيد الدفع',
  review: 'الطلب تحت المراجعة',
  reversed_simulated: 'التحويل ارتدّ، والطلب يحتاج مراجعة',
  expired: 'انتهت صلاحية الطلب',
};

export default async function PayPage({ params }) {
  const { token } = await params;
  const order = getOrderByToken(token);
  if (!order) notFound();
  const merchant = getMerchant(order.merchantId);
  const dest = getDestination(order.destinationId);
  const flags = getFlags();
  const demo = isDemo();

  return (
    <div style={{ maxWidth: 560, margin: '0 auto' }}>
      {demo ? (
        <div className="banner off">
          <b>شاشة تجريبية.</b> هذه ليست مطالبة دفع حقيقية: لا تُحوّل أي مبلغ، ولا يوجد رقم محفظة
          ولا طلب فعلي وراءها.
        </div>
      ) : null}
      <div className="card" style={{ textAlign: 'center' }}>
        <span className="pill info">{merchant ? merchant.name : 'متجر'}</span>
        <h1 style={{ marginTop: 14 }}>مطلوب دفعه</h1>
        <div style={{ fontSize: 40, fontWeight: 800, margin: '6px 0' }}>
          {egp(order.expectedTotal)} <span style={{ fontSize: 18 }}>ج.م</span>
        </div>
        <p className="muted">مرجع الطلب: <b>{order.ref}</b></p>
      </div>

      <div className="card">
        <h2>{demo ? 'ما ستعرضه الصفحة عند التفعيل' : 'طريقة الدفع'}</h2>
        <ul className="muted">
          {demo ? (
            <>
              <li>اسم التاجر والمبلغ المطلوب والمرجع، ثم رقم المحفظة المستلمة.</li>
              <li>لا تُطلب أي بيانات بنكية أو كلمة سر، ولا تُحصّل البوابة المبلغ.</li>
              <li>لا يوجد هنا أي تعليمات تحويل، ولا مبلغ حقيقي، ولا طلب فعلي.</li>
            </>
          ) : (
            <>
              <li>افتح تطبيق محفظتك وحوّل المبلغ بالظبط كما هو مكتوب أعلاه.</li>
              <li>اكتب المرجع <b>{order.ref}</b> في خانة الملاحظات إن كانت متاحة.</li>
              <li>
                المحفظة المستلمة: {dest ? dest.label : 'محفظة المتجر'}
                {dest && dest.last4 ? ` — تنتهي بـ ${dest.last4}` : ''}
              </li>
            </>
          )}
        </ul>
        <div className="note">
          الحالة الآن: <b>{PAY_STATUS[order.status] || order.status}</b>.
          {demo
            ? ' لا يوجد تحويل ولا دفع في هذه الشاشة التجريبية.'
            : flags.settlementEnabled
              ? ''
              : ' تأكيد الدفع الآلي غير مفعّل في هذه المرحلة.'}
        </div>
      </div>

      <div className="card">
        <h2>عن الكسر في المبلغ</h2>
        {demo ? (
          <p className="muted">
            الكسر هنا قيمة تجريبية داخل بيانات الاختبار فقط، ولا يمثّل مبلغًا حقيقيًا ولا فاتورة
            حقيقية. لا يوجد في هذه الشاشة أي مطالبة دفع ولا أي مراجعة لتحويل.
          </p>
        ) : (
          <p className="muted">
            الكسر المميز في المبلغ هو {String(order.uniqueCents).padStart(2, '0')} قرش، ووظيفته
            تمييز طلبك عن غيره عند المطابقة. لو حوّلت مبلغًا مختلفًا، اكتب المرجع في الملاحظات
            وسيُراجع الطلب.
          </p>
        )}
      </div>
    </div>
  );
}
