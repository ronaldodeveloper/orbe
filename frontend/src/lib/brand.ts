import type { CSSProperties } from 'react';
import type { BrandTheme } from '@/types';

/** Ordem oficial das colunas da Torre de Controle (marcas do seed). Novas marcas entram no fim. */
export const SEED_BRAND_ORDER = ['cefas', 'imobiliaria', 'zen-seguros', '21-go'];

const FALLBACK_PRIMARY = '#6366F1';
const FALLBACK_SECONDARY = '#818CF8';

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

function normalizeHex(value: unknown, fallback: string): string {
  return isHexColor(value) ? value.trim().toUpperCase() : fallback;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const normalized = hex.replace('#', '');
  return {
    r: parseInt(normalized.slice(0, 2), 16),
    g: parseInt(normalized.slice(2, 4), 16),
    b: parseInt(normalized.slice(4, 6), 16),
  };
}

/** Luminância relativa (WCAG) para escolher texto claro ou escuro sobre a cor da marca. */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Texto legível sobre a cor primária da marca (#0B0E15 ou #FFFFFF). */
export function readableInk(backgroundHex: string): string {
  const luminance = relativeLuminance(isHexColor(backgroundHex) ? backgroundHex : FALLBACK_PRIMARY);
  return luminance > 0.26 ? '#0B0E15' : '#FFFFFF';
}

function buildBrandVariables(primaryInput: unknown, secondaryInput: unknown): CSSProperties {
  const primary = normalizeHex(primaryInput, FALLBACK_PRIMARY);
  const secondary = normalizeHex(secondaryInput, primary);
  const onPrimary = readableInk(primary);

  return {
    '--brand-primary': primary,
    '--brand-secondary': secondary,
    '--brand-primary-hover': `color-mix(in srgb, ${primary} 84%, #000000)`,
    '--brand-soft': `color-mix(in srgb, ${primary} 13%, transparent)`,
    '--brand-soft-strong': `color-mix(in srgb, ${primary} 24%, transparent)`,
    '--brand-border': `color-mix(in srgb, ${primary} 38%, transparent)`,
    '--brand-border-strong': `color-mix(in srgb, ${primary} 58%, transparent)`,
    '--brand-glow': `color-mix(in srgb, ${primary} 46%, transparent)`,
    '--brand-text': `color-mix(in srgb, ${primary} 64%, var(--text))`,
    '--brand-on-primary': onPrimary,
    '--brand-gradient': `linear-gradient(135deg, ${primary} 0%, ${secondary} 100%)`,
  } as CSSProperties;
}

/** Aplica "Modo Foco": todas as variáveis derivadas da paleta da marca para o tema atual. */
export function brandStyle(theme: Partial<BrandTheme> | null | undefined): CSSProperties {
  return buildBrandVariables(theme?.primary, theme?.secondary);
}

export function brandAccentStyle(primaryInput: unknown): CSSProperties {
  return buildBrandVariables(primaryInput, primaryInput);
}

export function sortBrands<T extends { slug: string; createdAt?: string }>(brands: T[]): T[] {
  return [...brands].sort((a, b) => {
    const indexA = SEED_BRAND_ORDER.indexOf(a.slug);
    const indexB = SEED_BRAND_ORDER.indexOf(b.slug);
    if (indexA !== -1 && indexB !== -1) return indexA - indexB;
    if (indexA !== -1) return -1;
    if (indexB !== -1) return 1;
    const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return dateA - dateB || a.slug.localeCompare(b.slug);
  });
}
