'use client';

import { brandAccentStyle } from '@/lib/brand';
import type { Brand, BrandLite } from '@/types';

interface BrandTabsProps<T extends Brand | BrandLite> {
  brands: T[];
  value: string | 'all';
  onChange: (value: string | 'all', brand: T | null) => void;
  includeAll?: boolean;
  allLabel?: string;
  className?: string;
  ariaLabel?: string;
}

/** Seletor horizontal de marcas com ponto de cor e estado ativo tingido pela própria marca. */
export function BrandTabs<T extends Brand | BrandLite>({
  brands,
  value,
  onChange,
  includeAll = false,
  allLabel = 'Consolidado',
  className = '',
  ariaLabel = 'Selecionar marca',
}: BrandTabsProps<T>) {
  return (
    <div className={`brand-tabs ${className}`.trim()} role="tablist" aria-label={ariaLabel}>
      {includeAll ? (
        <button
          type="button"
          role="tab"
          aria-selected={value === 'all'}
          className={`brand-tab ${value === 'all' ? 'is-active' : ''}`.trim()}
          onClick={() => onChange('all', null)}
        >
          <span className="brand-tab__all" aria-hidden="true">
            ✦
          </span>
          {allLabel}
        </button>
      ) : null}
      {brands.map((brand) => {
        const active = value === brand.id;
        return (
          <button
            key={brand.id}
            type="button"
            role="tab"
            aria-selected={active}
            className={`brand-tab ${active ? 'is-active' : ''}`.trim()}
            style={brandAccentStyle(brand.theme.primary)}
            onClick={() => onChange(brand.id, brand)}
          >
            <span className="brand-tab__dot" style={{ background: brand.theme.primary }} aria-hidden="true" />
            {brand.name}
          </button>
        );
      })}
    </div>
  );
}
