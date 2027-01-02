import { useState } from 'react';
import { Languages } from 'lucide-react';
import { useInterfaceLocale } from '@/hooks/useInterfaceLocale';
import { saveInterfaceLocale } from '@/lib/interface-locale.mjs';
import { WORLD_LANGUAGES } from '@/lib/world-languages.mjs';

/** One language choice for every page, public and signed in. */
export default function LanguageSelect({ className = '' }) {
  const { locale } = useInterfaceLocale();
  const [failed, setFailed] = useState(false);
  return (
    <span className={`language-select ${className}`}>
      <Languages size={19} aria-hidden="true" />
      <select translate="no" aria-label="Language" title="Language" value={locale} aria-invalid={failed || undefined}
        onChange={event => setFailed(!saveInterfaceLocale(event.target.value))}>
        {WORLD_LANGUAGES.map(({ code, name, english }) => <option key={code} value={code} lang={code}>{name === english ? name : `${name} (${english})`}</option>)}
      </select>
    </span>
  );
}
