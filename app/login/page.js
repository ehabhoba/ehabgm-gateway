import { loginAction } from '../actions';

export default function Login({ searchParams }) {
  return (
    <div style={{ maxWidth: 460 }}>
      <h1>دخول لوحة التاجر</h1>
      <p className="muted">
        الدخول بكود وصول للمرحلة التأسيسية. الحسابات المتعددة تُدار لاحقًا عبر مزوّد
        هوية، وليس عبر كلمات سر محلية.
      </p>
      <form action={loginAction} className="card">
        <label htmlFor="code">كود الوصول</label>
        <input id="code" name="code" type="password" autoComplete="off" required />
        <div style={{ height: 12 }} />
        <button type="submit">دخول</button>
        {searchParams?.error ? (
          <p className="muted" style={{ marginTop: 12, color: 'var(--danger)' }}>
            الكود غير صحيح، أو أن المتغير DASHBOARD_ACCESS_CODE غير مضبوط على السيرفر.
          </p>
        ) : null}
      </form>
    </div>
  );
}
