import type { LucideIcon } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { OrbitalMark } from './orbital-mark';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <span className="empty-state__icon" aria-hidden="true">
        <Icon size={24} strokeWidth={1.8} />
      </span>
      <p className="empty-state__title">{title}</p>
      {description ? <p className="empty-state__description">{description}</p> : null}
      {action ? <div className="empty-state__actions">{action}</div> : null}
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  description: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorState({ title = 'Não foi possível carregar', description, onRetry, retryLabel = 'Tentar novamente' }: ErrorStateProps) {
  return (
    <div className="empty-state" role="alert">
      <span className="empty-state__icon" style={{ background: 'var(--danger-soft)', borderColor: 'var(--danger-border)', color: 'var(--danger)' }}>
        <OrbitalMark size={24} />
      </span>
      <p className="empty-state__title">{title}</p>
      <p className="empty-state__description">{description}</p>
      {onRetry ? (
        <div className="empty-state__actions">
          <button type="button" className="btn btn--secondary btn--sm" onClick={onRetry}>
            {retryLabel}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function PageLoader({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div className="loading-block" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

/** Tela cheia de carregamento usada na restauração de sessão e redirecionamentos. */
export function FullScreenLoader({ label = 'Alinhando os seus canais…' }: { label?: string }) {
  return (
    <div className="boot-screen" role="status" aria-live="polite">
      <div className="boot-screen__orb">
        <OrbitalMark size={58} />
      </div>
      <p className="boot-screen__word">orbe</p>
      <p className="boot-screen__label">{label}</p>
    </div>
  );
}

export function Skeleton({ width, height = 14, radius = 8, style }: { width?: number | string; height?: number | string; radius?: number; style?: CSSProperties }) {
  return <span className="skeleton" style={{ display: 'block', width: width ?? '100%', height, borderRadius: radius, ...style }} aria-hidden="true" />;
}
