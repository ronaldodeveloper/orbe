import type { CSSProperties } from 'react';
import { brandAccentStyle } from '@/lib/brand';
import { initials } from '@/lib/format';

interface AvatarProps {
  name: string | null | undefined;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  tone?: 'brand' | 'neutral' | 'solid' | 'accent';
  /** Cor primária da marca quando tone="accent". */
  accent?: string | null;
  square?: boolean;
  className?: string;
}

export function Avatar({ name, size = 'md', tone = 'brand', accent, square = false, className = '' }: AvatarProps) {
  const sizeClass = size === 'md' ? '' : `avatar--${size}`;
  const toneClass = tone === 'accent' ? 'avatar--accent' : `avatar--${tone}`;
  const style: CSSProperties | undefined = tone === 'accent' ? brandAccentStyle(accent ?? undefined) : undefined;

  return (
    <span
      className={`avatar ${sizeClass} ${toneClass} ${square ? 'avatar--round-lg' : ''} ${className}`.replace(/\s+/g, ' ').trim()}
      style={style}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}
