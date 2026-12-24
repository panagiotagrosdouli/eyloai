// Initial reviewed-in-code draft catalog. Not a declaration of full interface support.
export const PUBLIC_NAVIGATION_MESSAGES = Object.freeze({
  en: Object.freeze({ products: 'Products', research: 'Research', opportunities: 'Opportunities', company: 'Company', pricing: 'Pricing', login: 'Log in', register: 'Get started' }),
  el: Object.freeze({ products: 'Προϊόντα', research: 'Έρευνα', opportunities: 'Ευκαιρίες', company: 'Εταιρεία', pricing: 'Τιμές', login: 'Σύνδεση', register: 'Ξεκινήστε' }),
  fr: Object.freeze({ products: 'Produits', research: 'Recherche', opportunities: 'Opportunités', company: 'Entreprise', pricing: 'Tarifs', login: 'Se connecter', register: 'Commencer' }),
  de: Object.freeze({ products: 'Produkte', research: 'Forschung', opportunities: 'Möglichkeiten', company: 'Unternehmen', pricing: 'Preise', login: 'Anmelden', register: 'Jetzt starten' }),
  es: Object.freeze({ products: 'Productos', research: 'Investigación', opportunities: 'Oportunidades', company: 'Empresa', pricing: 'Precios', login: 'Iniciar sesión', register: 'Empezar' }),
});
export function publicNavigationMessage(locale, key) {
  const catalog = Object.hasOwn(PUBLIC_NAVIGATION_MESSAGES, locale) ? PUBLIC_NAVIGATION_MESSAGES[locale] : PUBLIC_NAVIGATION_MESSAGES.en;
  return Object.hasOwn(catalog, key) ? catalog[key] : Object.hasOwn(PUBLIC_NAVIGATION_MESSAGES.en, key) ? PUBLIC_NAVIGATION_MESSAGES.en[key] : '';
}
