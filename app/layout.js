import './globals.css';

export const metadata = {
  title: 'Ehabgm Gateway',
  description: 'بوابة استلام المدفوعات للمحافظ وInstaPay — نسخة تأسيسية',
};

export default function RootLayout({ children }) {
  return (
    <html lang="ar" dir="rtl">
      <body>
        <header className="top">
          <div className="wrap">
            <a className="brand" href="/">
              Ehabgm <span>Gateway</span>
            </a>
            <nav>
              <a href="/dashboard">لوحة التاجر</a>
              <a href="/dashboard/review">قائمة المراجعة</a>
              <a href="/login">دخول</a>
            </nav>
          </div>
        </header>
        <main className="wrap">{children}</main>
        <footer className="foot wrap">
          نسخة تأسيسية. استقبال الرسائل الحقيقية وتأكيد الدفع وإضافة الأرصدة كلها مقفولة
          وموسومة بوضوح داخل اللوحة. لا تُنفَّذ أي تحويلات ولا تُقرأ رسائل.
        </footer>
      </body>
    </html>
  );
}
