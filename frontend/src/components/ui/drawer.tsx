'use client';

import { X } from 'lucide-react';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  kicker?: ReactNode;
  subtitle?: ReactNode;
  width?: number;
  footer?: ReactNode;
  children: ReactNode;
  locked?: boolean;
}

/** Painel lateral deslizante (ficha de lead, edição de contato etc.). */
export function Drawer({ open, onClose, title, kicker, subtitle, width = 480, footer, children, locked = false }: DrawerProps) {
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

  const style = { '--drawer-w': `${width}px` } as CSSProperties;

  return createPortal(
    <div className="drawer-root" role="presentation">
      <div
        className="drawer-backdrop"
        onClick={() => {
          if (!locked) onClose();
        }}
      />
      <aside className="drawer" style={style} role="dialog" aria-modal="true">
        <header className="drawer__header">
          <div style={{ minWidth: 0 }}>
            {kicker ? <p className="modal__kicker">{kicker}</p> : null}
            <h2 className="modal__title" style={{ fontSize: 25 }}>{title}</h2>
            {subtitle ? <p className="modal__subtitle">{subtitle}</p> : null}
          </div>
          <button type="button" className="modal__close" onClick={onClose} aria-label="Fechar painel" disabled={locked}>
            <X size={17} />
          </button>
        </header>
        <div className="drawer__body">{children}</div>
        {footer ? <footer className="drawer__footer">{footer}</footer> : null}
      </aside>
    </div>,
    document.body,
  );
}
