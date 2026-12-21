'use client';

import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { ToastContext, type ToastContextValue, type ToastItem, type ToastTone } from '@/hooks/use-toast';

const TONE_ICON: Record<ToastTone, typeof Info> = {
  success: CheckCircle2,
  danger: AlertTriangle,
  info: Info,
};

const AUTO_DISMISS_MS = 5200;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: string) => {
    setItems((current) => current.filter((item) => item.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const toast = useCallback(
    (tone: ToastTone, title: string, description?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setItems((current) => [...current.slice(-3), { id, tone, title, description }]);
      const timer = setTimeout(() => dismiss(id), AUTO_DISMISS_MS);
      timers.current.set(id, timer);
    },
    [dismiss],
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      toast,
      success: (title, description) => toast('success', title, description),
      error: (title, description) => toast('danger', title, description),
      info: (title, description) => toast('info', title, description),
      dismiss,
    }),
    [toast, dismiss],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-viewport" aria-live="polite" aria-atomic="false">
        {items.map((item) => {
          const Icon = TONE_ICON[item.tone];
          return (
            <div key={item.id} className={`toast toast--${item.tone}`} role="status">
              <span className="toast__icon" aria-hidden="true">
                <Icon size={18} strokeWidth={2.1} />
              </span>
              <div className="toast__content">
                <p className="toast__title">{item.title}</p>
                {item.description ? <p className="toast__description">{item.description}</p> : null}
              </div>
              <button type="button" className="toast__close" onClick={() => dismiss(item.id)} aria-label="Fechar notificação">
                <X size={15} />
              </button>
              <span className="toast__progress" aria-hidden="true" />
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
