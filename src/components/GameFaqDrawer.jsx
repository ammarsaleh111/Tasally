'use client';

import Link from 'next/link';
import Modal from './Modal';

export default function GameFaqDrawer({ isOpen, onClose, title, faqs = [], moreHref = '/faq' }) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} size="md">
      <div className="space-y-3">
        {faqs.slice(0, 4).map(({ question, answer }) => (
          <details key={question} className="rounded-xl border border-border bg-card p-3">
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">{question}</summary>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{answer}</p>
          </details>
        ))}
      </div>
      <Link href={moreHref} onClick={onClose} className="mt-5 inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm font-medium hover:bg-surface-hover">
        More FAQs
      </Link>
    </Modal>
  );
}
