import Link from 'next/link';
import { getFlags } from '../lib/flags';

export default function Home() {
  const flags = getFlags();
  return (
    <div>
      <section className="hero">
        <span className="pill info">مرحلة تأسيس</span>
        <h1>بوابة استلام المدفوعات للمحافظ وInstaPay</h1>
        <p className="muted" style={{ maxWidth: 720 }}>
          طلبات دفع بمرجع فريد، ومطابقة ذكية للتحويلات الواردة، وقائمة مراجعة لكل حالة
          غير مؤكدة. البوابة لا تمسك أموال العميل: التحويل يذهب إلى محفظة التاجر مباشرة،
          والنظام يوثّق ويراجع.
        </p>
        <div className="chips">
          <span className="pill">مرجع فريد لكل طلب</span>
          <span className="pill">مطابق مبدئيًا ≠ مدفوع</span>
          <span className="pill">حدود المحافظ: تنبيه وإيقاف، بلا تدوير</span>
          <span className="pill">كل قرار له أثر في السجل</span>
        </div>
      </section>

      <div className="grid g3">
        <div className="card">
          <h3>للتاجر</h3>
          <p className="muted">
            ينشئ طلبًا بمبلغ ومرجع، يرى ما وصل وما لم يصل، ويعرف بالضبط ما يحتاج مراجعة
            بشرية.
          </p>
          <Link href="/dashboard"><button>لوحة التاجر</button></Link>
        </div>
        <div className="card">
          <h3>للعميل</h3>
          <p className="muted">
            يحوّل بالمبلغ والمرجع الظاهرين في صفحة الطلب. لا يُطلب منه أي بيانات بنكية أو
            كلمة سر.
          </p>
          <span className="pill">صفحة الدفع تُفتح بعد التفعيل</span>
        </div>
        <div className="card">
          <h3>ما هو مقفول الآن</h3>
          <ul className="muted" style={{ marginBottom: 0 }}>
            <li>استقبال رسائل أو إشعارات حقيقية: {flags.intakeEnabled ? 'مفعّل' : 'مقفول'}</li>
            <li>تأكيد الدفع وإضافة الرصيد: {flags.settlementEnabled ? 'مفعّل' : 'مقفول'}</li>
            <li>تنفيذ الطلب تلقائيًا: {flags.fulfilmentEnabled ? 'مفعّل' : 'مقفول'}</li>
          </ul>
        </div>
      </div>

      <div className="card">
        <h2>مبدأ العمل</h2>
        <ul className="muted">
          <li>المطابقة بالمبلغ والمرجع تعطي حالة «مطابق مبدئيًا» فقط، ولا تُحتسب مبيعات.</li>
          <li>لا تُصبح العملية «مدفوع» إلا بمصدر تأكيد أقوى ومنفصل.</li>
          <li>التحويلات غير المطابقة تُعرض في قائمة مستقلة، ولا تُضاف للمبيعات، ولا تُوصف بأنها شخصية.</li>
          <li>عند اقتراب محفظة من حدّها الشهري: تنبيه، ثم إيقاف الطلبات الجديدة عليها.</li>
        </ul>
      </div>
    </div>
  );
}
