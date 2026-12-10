import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Markdown from 'markdown-to-jsx';
import { ArrowRight, FileText, Loader2, ShieldCheck } from 'lucide-react';
import { platformApi, type LegalPage as LegalPageModel } from '@/lib/platform';

const FALLBACK: Record<string, { title: string; body: string }> = {
  terms: {
    title: 'الشروط والأحكام',
    body: `## استخدام الخدمة
«ميزان» تطبيق شخصي لإدارة الأموال يقدّم لك تسجيل الحركات والالتزامات والميزانيات وعرض تقاريرها. باستخدامك التطبيق فإنك توافق على هذه الشروط. إن لم توافق عليها، يُرجى التوقف عن استخدام الخدمة.

## الحساب والبيانات
- أنت مسؤول عن دقة البيانات التي تُدخلها وعن الحفاظ على سرية وسيلة الدخول التي تستخدمها.
- تبقى بياناتك ملكًا لك. تُخزَّن بياناتك على جهازك أولًا، ولا تُرفع إلى السحابة إلا عند تفعيل المزامنة واختيارك لها صراحةً.
- يمكنك حذف بياناتك في أي وقت من صفحة الإعدادات.

## طبيعة الخدمة وإخلاء المسؤولية المالية
- «ميزان» أداة تنظيمية وتعليمية، وليس جهة استشارة مالية أو ضريبية أو قانونية مرخّصة.
- الأرقام والملخصات والتوقعات المعروضة مبنية على ما تُدخله من بيانات، ولا تُعدّ نصيحة استثمارية أو ضمانًا لنتيجة مالية.
- القرارات المالية التي تتخذها مسؤوليتك وحدك.

## الاستخدام المقبول
يُمنع استخدام التطبيق في أي نشاط مخالف للقانون، أو محاولة تعطيل الخدمة أو اختراقها، أو إساءة استخدام نقاط الاتصال بالدعم الفني.

## التعديلات
قد نحدّث هذه الشروط عند تطوير الخدمة، ويُعدّ استمرارك في الاستخدام بعد نشر التحديث موافقةً عليه.

## التواصل
لأي استفسار بشأن هذه الشروط، افتح تذكرة من صفحة «الدعم الفني» داخل التطبيق.`,
  },
  privacy: {
    title: 'سياسة الخصوصية',
    body: `## المبدأ الأساسي
بياناتك المالية شخصية وحسّاسة. صُمّم «ميزان» ليعمل على جهازك أولًا، ولا نجمع بياناتك المالية لأي غرض تجاري.

## ما الذي نحفظه
- الحركات والحسابات والالتزامات والميزانيات التي تُدخلها بنفسك.
- إعداداتك المحلية: العملة، اسم التطبيق، وتفضيلات العرض.
- بيانات الدخول الأساسية (بريدك الإلكتروني) عند اختيارك إنشاء حساب لتفعيل المزامنة.

تُحفظ هذه البيانات في ذاكرة المتصفح على جهازك، ولا تُرسل إلى أي جهة خارجية ما لم تفعّل المزامنة السحابية بنفسك.

## المزامنة السحابية
المزامنة اختيارية بالكامل. عند تفعيلها يُرفع دفترك مشفّرًا عبر قناة آمنة إلى حسابك السحابي المرتبط ببريدك، بهدف استعادته على أجهزتك الأخرى فقط. يمكنك إيقاف المزامنة أو حذف نسختك السحابية في أي وقت.

## المشاركة والتصدير
- صور كشف الحساب وملفات PDF تُنشأ داخل جهازك، ولا تُرسل إلى خدمة خارجية.
- أنت من يقرر مشاركة أي صورة أو ملف، ونحن لا نطّلع على ما تشاركه.

## الإعلانات
قد تظهر مساحات إعلانية محدودة داخل التطبيق. لا نشارك بياناتك المالية مع المعلنين، ولا تُستخدم أرقامك في استهداف إعلاني.

## ملفات تعريف الارتباط والتخزين المحلي
نستخدم التخزين المحلي لحفظ إعداداتك وجلسة دخولك فقط. لا نستخدم أدوات تتبّع إعلانية خارجية.

## حقوقك
- الاطلاع على بياناتك المحفوظة وتصديرها.
- تصحيح أي بيانات أو حذفها.
- حذف الحساب والبيانات المرتبطة به.
- سحب موافقتك على المزامنة في أي وقت.

## أمان البيانات
نتّبع ممارسات حماية معقولة تشمل الاتصال المشفّر وأدوات دخول موثوقة. لكن لا يمكن ضمان الأمان المطلق لأي خدمة رقمية، لذا ننصحك باستخدام جهاز موثوق وكلمة مرور قوية.

## خصوصية الأطفال
الخدمة غير موجّهة لمن هم دون 18 عامًا، ولا نجمع بياناتهم عن قصد.

## تحديثات السياسة
قد نحدّث هذه السياسة عند إضافة ميزات جديدة، وسيظهر تاريخ آخر تحديث أعلى الصفحة.

## التواصل
لأي طلب متعلق بخصوصيتك، افتح تذكرة من صفحة «الدعم الفني».`,
  },
};

const ICONS: Record<string, typeof FileText> = {
  terms: FileText,
  privacy: ShieldCheck,
};

const RELATED = [
  { to: '/terms', label: 'الشروط والأحكام' },
  { to: '/privacy', label: 'سياسة الخصوصية' },
  { to: '/support', label: 'الدعم الفني' },
];

export default function LegalPage() {
  const { slug = 'terms' } = useParams();
  const fallback = FALLBACK[slug] ?? FALLBACK.terms;
  const [page, setPage] = useState<LegalPageModel | null>(null);
  const [loading, setLoading] = useState(true);
  const Icon = ICONS[slug] ?? FileText;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setPage(null);
    platformApi
      .legalPage(slug)
      .then((result) => {
        if (!cancelled && result?.body?.trim()) setPage(result);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const body = page?.body?.trim() || fallback.body;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link
        to="/profile"
        className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowRight className="h-3.5 w-3.5 rotate-180" strokeWidth={2} />
        رجوع إلى حسابي
      </Link>

      <header className="rounded-3xl bg-primary p-5 text-primary-foreground md:p-7">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary-foreground/12">
          <Icon className="h-5 w-5" strokeWidth={1.8} />
        </span>
        <h1 className="mt-4 text-[24px] font-semibold leading-snug md:text-[28px]">
          {page?.title || fallback.title}
        </h1>
        <p className="mt-2 text-[12.5px] leading-6 text-primary-foreground/75">
          آخر تحديث:{' '}
          {new Date().toLocaleDateString('ar-EG-u-nu-latn', { year: 'numeric', month: 'long' })}
        </p>
      </header>

      <article className="rounded-2xl border border-border bg-card p-5 md:p-7">
        {loading && !page ? (
          <p className="mb-4 flex items-center gap-2 text-[12.5px] text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            جارٍ تحديث النص من الخادم…
          </p>
        ) : null}

        <div className="legal-prose space-y-3 text-[13.5px] leading-8 text-foreground">
          <Markdown
            options={{
              overrides: {
                h2: {
                  component: 'h2',
                  props: {
                    className: 'mt-6 text-[16px] font-semibold text-foreground first:mt-0',
                  },
                },
                h3: {
                  component: 'h3',
                  props: { className: 'mt-5 text-[14.5px] font-semibold text-foreground' },
                },
                p: { component: 'p', props: { className: 'text-[13.5px] leading-8' } },
                ul: {
                  component: 'ul',
                  props: { className: 'list-disc space-y-1.5 ps-5 text-muted-foreground' },
                },
                li: { component: 'li', props: { className: 'leading-8' } },
                a: {
                  component: 'a',
                  props: {
                    className: 'font-medium text-primary underline underline-offset-4',
                  },
                },
              },
            }}
          >
            {body}
          </Markdown>
        </div>
      </article>

      <div className="flex flex-wrap gap-2">
        {RELATED.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="rounded-xl border border-border px-3 py-2 text-[12.5px] font-medium text-foreground transition-colors hover:bg-secondary"
          >
            {item.label}
          </Link>
        ))}
      </div>
    </div>
  );
}