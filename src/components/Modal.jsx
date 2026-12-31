'use client';

import { useId, useLayoutEffect, useRef } from 'react';

const sizeStyles = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
};

/** @param {{isOpen: boolean, title?: string, children: import('react').ReactNode, actions?: import('react').ReactNode, onClose?: () => void, size?: 'sm'|'md'|'lg'|'xl', wide?: boolean, showCloseButton?: boolean, closeOnEscape?: boolean, closeOnBackdrop?: boolean, className?: string}} props */
export default function Modal({
  isOpen,
  title,
  children,
  actions,
  onClose,
  size = 'sm',
  wide = false,
  showCloseButton = true,
  closeOnEscape = true,
  closeOnBackdrop = true,
  className = '',
}) {
  const dialogRef = useRef(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog) return;
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      queueMicrotask(() => {
        if (dialog.open) return;
        if (trigger instanceof HTMLElement && trigger.isConnected && !trigger.matches(':disabled') && trigger !== document.body) {
          trigger.focus({ preventScroll: true });
        } else if (!document.querySelector('dialog[open]')) {
          document.getElementById('main-content')?.focus({ preventScroll: true });
        }
      });
    };
  }, [isOpen]);

  if (!isOpen) return null;

  function requestClose() {
    if (!onClose) return;
    dialogRef.current?.close();
    onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
      aria-label={title ? undefined : 'Dialog'}
      onCancel={event => {
        event.preventDefault();
        if (closeOnEscape) requestClose();
      }}
      onClick={event => {
        if (event.target === event.currentTarget && closeOnBackdrop) requestClose();
      }}
      onKeyDown={event => {
        if (event.key !== 'Tab') return;
        const controls = [...event.currentTarget.querySelectorAll('button, a[href], input, select, textarea, summary, [tabindex]')]
          .filter(element => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length && getComputedStyle(element).visibility === "visible");
        const first = controls[0];
        const last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }}
      className={`fixed inset-0 m-auto w-[calc(100%-2rem)] ${sizeStyles[wide ? 'lg' : size]}
        max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-2xl border border-card-border
        bg-card text-foreground shadow-2xl backdrop:bg-background/70 backdrop:backdrop-blur-sm ${className}`}
    >
      <div className="relative p-4 sm:p-6">
        {showCloseButton && onClose && (
          <button
            type="button"
            onClick={requestClose}
            className="absolute end-2 top-2 grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Close dialog"
          >
            <span aria-hidden="true">✕</span>
          </button>
        )}
        {title && <h2 id={titleId} className="mb-4 px-10 text-center text-xl font-bold">{title}</h2>}
        {children}
        {actions && <div className="mt-6 flex flex-col gap-3">{actions}</div>}
      </div>
    </dialog>
  );
}
