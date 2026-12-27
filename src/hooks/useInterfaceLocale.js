import { useCallback, useEffect, useState } from 'react';
import { getInterfaceLocale, subscribeInterfaceLocale, translateInterface } from '@/lib/interface-locale.mjs';

export function useInterfaceLocale() {
  const [locale, setLocale] = useState(getInterfaceLocale);
  useEffect(() => subscribeInterfaceLocale(setLocale), []);
  const t = useCallback((key) => translateInterface(locale, key), [locale]);
  return { locale, t };
}
