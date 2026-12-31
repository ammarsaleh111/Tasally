'use client';

import { useId } from 'react';
import Modal from './Modal';
import ShareResults from './ShareResults';

export default function GameCompletion({ title, isOpen, onClose, children, share, size }) {
  const headingId = useId();
  const content = <>
    {children}
    {share && <ShareResults {...share} />}
  </>;

  if (isOpen !== undefined) {
    return <Modal isOpen={isOpen} onClose={onClose} title={title} size={size}>{content}</Modal>;
  }

  return (
    <section aria-labelledby={headingId} className="space-y-4 rounded-2xl border border-card-border bg-card p-4 sm:p-6">
      <h2 id={headingId} className="text-center text-xl font-bold text-foreground">{title}</h2>
      {content}
    </section>
  );
}
