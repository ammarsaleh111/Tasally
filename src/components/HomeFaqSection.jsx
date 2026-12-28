import Link from 'next/link';
import { homeFaqs } from '@/content/faqs';

export default function HomeFaqSection() {
  return (
    <section aria-labelledby="home-faq-title" className="border-t border-[var(--line)] pt-6">
      <div className="grid gap-5 lg:grid-cols-[1fr_2fr]">
        <div className="flex flex-wrap items-baseline gap-x-4 lg:block">
          <h2 id="home-faq-title" className="font-serif text-3xl font-semibold tracking-tight">Good to know</h2>
          <Link
            href="/faq"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--highlight)] underline underline-offset-4"
          >
            See all FAQs
          </Link>
        </div>

        <div className="space-y-2">
          {homeFaqs.map((faq) => (
            <details key={faq.question} className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4">
              <summary className="cursor-pointer py-3.5 text-sm font-semibold">
                {faq.question}
              </summary>
              <p className="pb-4 text-sm leading-6 text-[var(--secondary-ink)]">{faq.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
