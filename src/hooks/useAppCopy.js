import { useCallback } from 'react';
import { appCopy } from '@/lib/app-copy.mjs';
import { useInterfaceLocale } from '@/hooks/useInterfaceLocale';

export function useAppCopy() {
  const { locale } = useInterfaceLocale();
  const copy = useCallback(text => appCopy(locale, text), [locale]);
  return { copy, language: locale === 'el' ? 'el' : 'en' };
}
