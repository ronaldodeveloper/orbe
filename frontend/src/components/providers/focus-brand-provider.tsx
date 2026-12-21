'use client';

import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { FocusBrandContext } from '@/hooks/use-focus-brand';
import { brandStyle } from '@/lib/brand';
import type { BrandLite } from '@/types';

/**
 * Guarda a marca em foco (Modo Foco). O estilo derivado da paleta é aplicado
 * no contêiner principal do app, mantendo a barra lateral sempre neutra.
 */
export function FocusBrandProvider({ children }: { children: ReactNode }) {
  const [focusBrand, setFocusBrandState] = useState<BrandLite | null>(null);

  const setFocusBrand = useCallback((brand: BrandLite | null) => {
    setFocusBrandState(brand);
  }, []);

  const focusStyle = useMemo(() => (focusBrand ? brandStyle(focusBrand.theme) : undefined), [focusBrand]);

  const value = useMemo(
    () => ({ focusBrand, setFocusBrand, focusStyle }),
    [focusBrand, setFocusBrand, focusStyle],
  );

  return <FocusBrandContext.Provider value={value}>{children}</FocusBrandContext.Provider>;
}
