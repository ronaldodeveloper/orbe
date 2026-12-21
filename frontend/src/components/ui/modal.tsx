'use client';

import { X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  kicker?: ReactNode;
  subtitle?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  footer?: ReactNode;
  children: ReactNode;
  /** Impede fechar ao clicar no backdrop (ex.: formulário em envio). */
  locked?: boolean;
}

export function Modal({ open, onClose, title, kicker, subtitle, size = 'md', footer, children, locked = false }: ModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !locked) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose, locked]);

  if (!mounted || !open) return null;

  const sizeClass = size === 'md' ? '' : `modal--${size}`;

  return createPortal(
    <div className="modal-root" role="presentation">
      <div
        className="modal-backdrop"
        onClick={() => {
          if (!locked) onClose();
        }}
      />
      <section className={`modal ${sizeClass}`.trim()} role="dialog" aria-modal="true">
        <header className="modal__header">
          <div>
            {kicker ? <p className="modal__kicker">{kicker}</p> : null}
            <h2 className="modal__title">{title}</h2>
            {subtitle ? <p className="modal__subtitle">{subtitle}</p> : null}
          </div>
          <button type="button" className="modal__close" onClick={onClose} aria-label="Fechar" disabled={locked}>
            <X size={17} />
          </button>
        </header>
        <div className="modal__body">{children}</div>
        {footer ? <footer className="modal__footer">{footer}</footer> : null}
      </section>
    </div>,
    document.body,
  );
}
