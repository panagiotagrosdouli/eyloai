// Initial reviewed-in-code draft catalog. Not a declaration of full interface support.
export const PUBLIC_NAVIGATION_MESSAGES = Object.freeze({
  en: Object.freeze({ products: 'Products', research: 'Research', opportunities: 'Opportunities', company: 'Company', pricing: 'Pricing', login: 'Log in', register: 'Get started' }),
  el: Object.freeze({ products: 'Προϊόντα', research: 'Έρευνα', opportunities: 'Ευκαιρίες', company: 'Εταιρεία', pricing: 'Τιμές', login: 'Σύνδεση', register: 'Ξεκινήστε' }),
  fr: Object.freeze({ products: 'Produits', research: 'Recherche', opportunities: 'Opportunités', company: 'Entreprise', pricing: 'Tarifs', login: 'Se connecter', register: 'Commencer' }),
  de: Object.freeze({ products: 'Produkte', research: 'Forschung', opportunities: 'Möglichkeiten', company: 'Unternehmen', pricing: 'Preise', login: 'Anmelden', register: 'Jetzt starten' }),
  es: Object.freeze({ products: 'Productos', research: 'Investigación', opportunities: 'Oportunidades', company: 'Empresa', pricing: 'Precios', login: 'Iniciar sesión', register: 'Empezar' }),
  it: Object.freeze({"products":"Prodotti","research":"Ricerca","opportunities":"Opportunità","company":"Azienda","pricing":"Prezzi","login":"Accedi","register":"Inizia"}),
  pt: Object.freeze({"products":"Produtos","research":"Pesquisa","opportunities":"Oportunidades","company":"Empresa","pricing":"Preços","login":"Entrar","register":"Começar"}),
  nl: Object.freeze({"products":"Producten","research":"Onderzoek","opportunities":"Kansen","company":"Bedrijf","pricing":"Prijzen","login":"Inloggen","register":"Aan de slag"}),
  pl: Object.freeze({"products":"Produkty","research":"Badania","opportunities":"Możliwości","company":"Firma","pricing":"Cennik","login":"Zaloguj się","register":"Rozpocznij"}),
  uk: Object.freeze({"products":"Продукти","research":"Дослідження","opportunities":"Можливості","company":"Компанія","pricing":"Ціни","login":"Увійти","register":"Почати"}),
  ru: Object.freeze({"products":"Продукты","research":"Исследования","opportunities":"Возможности","company":"Компания","pricing":"Цены","login":"Войти","register":"Начать"}),
  tr: Object.freeze({"products":"Ürünler","research":"Araştırma","opportunities":"Fırsatlar","company":"Şirket","pricing":"Fiyatlar","login":"Giriş yap","register":"Başlayın"}),
  ar: Object.freeze({"products":"المنتجات","research":"البحث","opportunities":"الفرص","company":"الشركة","pricing":"الأسعار","login":"تسجيل الدخول","register":"ابدأ"}),
  he: Object.freeze({"products":"מוצרים","research":"מחקר","opportunities":"הזדמנויות","company":"החברה","pricing":"מחירים","login":"התחברות","register":"התחילו"}),
  hi: Object.freeze({"products":"उत्पाद","research":"शोध","opportunities":"अवसर","company":"कंपनी","pricing":"मूल्य","login":"लॉग इन करें","register":"शुरू करें"}),
  bn: Object.freeze({"products":"পণ্য","research":"গবেষণা","opportunities":"সুযোগ","company":"কোম্পানি","pricing":"মূল্য","login":"লগ ইন","register":"শুরু করুন"}),
  zh: Object.freeze({"products":"产品","research":"研究","opportunities":"机会","company":"公司","pricing":"价格","login":"登录","register":"开始使用"}),
  ja: Object.freeze({"products":"製品","research":"研究","opportunities":"機会","company":"会社情報","pricing":"料金","login":"ログイン","register":"始める"}),
  ko: Object.freeze({"products":"제품","research":"연구","opportunities":"기회","company":"회사","pricing":"요금","login":"로그인","register":"시작하기"}),
  id: Object.freeze({"products":"Produk","research":"Riset","opportunities":"Peluang","company":"Perusahaan","pricing":"Harga","login":"Masuk","register":"Mulai"}),
  vi: Object.freeze({"products":"Sản phẩm","research":"Nghiên cứu","opportunities":"Cơ hội","company":"Công ty","pricing":"Giá","login":"Đăng nhập","register":"Bắt đầu"}),
  th: Object.freeze({"products":"ผลิตภัณฑ์","research":"การวิจัย","opportunities":"โอกาส","company":"บริษัท","pricing":"ราคา","login":"เข้าสู่ระบบ","register":"เริ่มต้น"}),
  sw: Object.freeze({"products":"Bidhaa","research":"Utafiti","opportunities":"Fursa","company":"Kampuni","pricing":"Bei","login":"Ingia","register":"Anza"}),
  sv: Object.freeze({"products":"Produkter","research":"Forskning","opportunities":"Möjligheter","company":"Företag","pricing":"Priser","login":"Logga in","register":"Kom igång"}),
  fa: Object.freeze({"products":"محصولات","research":"پژوهش","opportunities":"فرصت‌ها","company":"شرکت","pricing":"قیمت‌ها","login":"ورود","register":"شروع کنید"}),
  ur: Object.freeze({"products":"مصنوعات","research":"تحقیق","opportunities":"مواقع","company":"کمپنی","pricing":"قیمتیں","login":"لاگ ان","register":"شروع کریں"}),
});
export function publicNavigationMessage(locale, key) {
  const catalog = Object.hasOwn(PUBLIC_NAVIGATION_MESSAGES, locale) ? PUBLIC_NAVIGATION_MESSAGES[locale] : PUBLIC_NAVIGATION_MESSAGES.en;
  return Object.hasOwn(catalog, key) ? catalog[key] : Object.hasOwn(PUBLIC_NAVIGATION_MESSAGES.en, key) ? PUBLIC_NAVIGATION_MESSAGES.en[key] : '';
}
