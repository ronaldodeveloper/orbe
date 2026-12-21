'use client';

import { createContext, useContext } from 'react';
import type { CSSProperties } from 'react';
import type { BrandLite } from '@/types';

export interface FocusBrandContextValue {
  focusBrand: BrandLite | null;
  setFocusBrand: (brand: BrandLite | null) => void;
  focusStyle: CSSProperties | undefined;
}

export const FocusBrandContext = createContext<FocusBrandContextValue>({
  focusBrand: null,
  setFocusBrand: () => undefined,
  focusStyle: undefined,
});

export function useFocusBrand(): FocusBrandContextValue {
  return useContext(FocusBrandContext);
}
