import { NAVIGATION_LABELS_EL } from './navigation/labels-el.mjs';
import { WORLD_LANGUAGE_CODES } from './world-languages.mjs';

// Interface locale availability is independent of EYRA response languages.
// The shell catalog covers navigation and shared controls. Domain-specific
// scientific copy can fall back to English until it has been reviewed.
export const DEFAULT_INTERFACE_LOCALE = 'en';
export const INTERFACE_LOCALES = WORLD_LANGUAGE_CODES;
// Codes some browsers report for a language listed under another code.
const ALIASES = { fil: 'tl', in: 'id' };

const CORE_TRANSLATIONS = Object.freeze({
  en: { Home: 'Home', Projects: 'Projects', 'EYRA Feed': 'EYRA Feed', Profile: 'Profile', Discover: 'Discover', 'My workspace': 'My workspace', Library: 'Library', Learn: 'Learn', Notes: 'Notes', Files: 'Files', Tasks: 'Tasks', Tools: 'Tools', Settings: 'Settings', Pricing: 'Pricing', 'Ask EYRA': 'Ask EYRA', 'EYRA Online': 'EYRA Online', 'Search everything': 'Search everything', 'Browse all tools': 'Browse all tools', 'Find a tool…': 'Find a tool…', 'Popular workflows': 'Popular workflows', 'Matching tools': 'Matching tools', 'Research workspace': 'Research workspace', 'Sign out': 'Sign out', 'Signing out…': 'Signing out…', 'Close navigation menu': 'Close navigation menu', 'Open navigation menu': 'Open navigation menu', 'All tools': 'All tools', Search: "Search", Menu: "Menu", Close: "Close", 'My tools': "My tools", Back: "Back", History: "History", Calendar: "Calendar", More: 'More' },
  el: { Home: 'Αρχική', Projects: 'Έργα', 'EYRA Feed': 'Ροή EYRA', Profile: 'Προφίλ', Discover: 'Ανακάλυψη', 'My workspace': 'Ο χώρος μου', Library: 'Βιβλιοθήκη', Learn: 'Μάθηση', Notes: 'Σημειώσεις', Files: 'Αρχεία', Tasks: 'Εργασίες', Tools: 'Εργαλεία', Settings: 'Ρυθμίσεις', Pricing: 'Πλάνα', 'Ask EYRA': 'Ρώτησε την EYRA', 'EYRA Online': 'EYRA Online', 'Search everything': 'Αναζήτηση παντού', 'Browse all tools': 'Όλα τα εργαλεία', 'Find a tool…': 'Βρες εργαλείο…', 'Popular workflows': 'Δημοφιλείς ροές', 'Matching tools': 'Ταιριαστά εργαλεία', 'Research workspace': 'Χώρος έρευνας', 'Sign out': 'Αποσύνδεση', 'Signing out…': 'Αποσύνδεση…', 'Close navigation menu': 'Κλείσιμο μενού', 'Open navigation menu': 'Άνοιγμα μενού', 'All tools': 'Όλα τα εργαλεία', Search: "Αναζήτηση", Menu: "Μενού", Close: "Κλείσιμο", 'My tools': "Τα εργαλεία μου", Back: "Πίσω", History: "Ιστορικό", Calendar: "Ημερολόγιο", More: 'Περισσότερα' },
  fr: { Home: 'Accueil', Projects: 'Projets', 'EYRA Feed': 'Fil EYRA', Profile: 'Profil', Discover: 'Découvrir', 'My workspace': 'Mon espace', Library: 'Bibliothèque', Learn: 'Apprendre', Notes: 'Notes', Files: 'Fichiers', Tasks: 'Tâches', Tools: 'Outils', Settings: 'Paramètres', Pricing: 'Tarifs', 'Ask EYRA': 'Demander à EYRA', 'EYRA Online': 'EYRA en ligne', 'Search everything': 'Tout rechercher', 'Browse all tools': 'Tous les outils', 'Find a tool…': 'Rechercher un outil…', 'Popular workflows': 'Flux populaires', 'Matching tools': 'Outils correspondants', 'Research workspace': 'Espace de recherche', 'Sign out': 'Se déconnecter', 'Signing out…': 'Déconnexion…', 'Close navigation menu': 'Fermer le menu', 'Open navigation menu': 'Ouvrir le menu', 'All tools': 'Tous les outils', Search: "Recherche", Menu: "Menu", Close: "Fermer", 'My tools': "Mes outils", Back: "Retour", History: "Historique", Calendar: "Calendrier", More: 'Plus' },
  de: { Home: 'Start', Projects: 'Projekte', 'EYRA Feed': 'EYRA-Feed', Profile: 'Profil', Discover: 'Entdecken', 'My workspace': 'Mein Bereich', Library: 'Bibliothek', Learn: 'Lernen', Notes: 'Notizen', Files: 'Dateien', Tasks: 'Aufgaben', Tools: 'Werkzeuge', Settings: 'Einstellungen', Pricing: 'Preise', 'Ask EYRA': 'EYRA fragen', 'EYRA Online': 'EYRA online', 'Search everything': 'Alles durchsuchen', 'Browse all tools': 'Alle Werkzeuge', 'Find a tool…': 'Werkzeug suchen…', 'Popular workflows': 'Beliebte Abläufe', 'Matching tools': 'Passende Werkzeuge', 'Research workspace': 'Forschungsbereich', 'Sign out': 'Abmelden', 'Signing out…': 'Abmeldung…', 'Close navigation menu': 'Menü schließen', 'Open navigation menu': 'Menü öffnen', 'All tools': 'Alle Werkzeuge', Search: "Suche", Menu: "Menü", Close: "Schließen", 'My tools': "Meine Werkzeuge", Back: "Zurück", History: "Verlauf", Calendar: "Kalender", More: 'Mehr' },
  es: { Home: 'Inicio', Projects: 'Proyectos', 'EYRA Feed': 'Feed de EYRA', Profile: 'Perfil', Discover: 'Descubrir', 'My workspace': 'Mi espacio', Library: 'Biblioteca', Learn: 'Aprender', Notes: 'Notas', Files: 'Archivos', Tasks: 'Tareas', Tools: 'Herramientas', Settings: 'Ajustes', Pricing: 'Precios', 'Ask EYRA': 'Preguntar a EYRA', 'EYRA Online': 'EYRA en línea', 'Search everything': 'Buscar en todo', 'Browse all tools': 'Todas las herramientas', 'Find a tool…': 'Buscar herramienta…', 'Popular workflows': 'Flujos populares', 'Matching tools': 'Herramientas coincidentes', 'Research workspace': 'Espacio de investigación', 'Sign out': 'Cerrar sesión', 'Signing out…': 'Cerrando sesión…', 'Close navigation menu': 'Cerrar menú', 'Open navigation menu': 'Abrir menú', 'All tools': 'Todas las herramientas', Search: "Buscar", Menu: "Menú", Close: "Cerrar", 'My tools': "Mis herramientas", Back: "Atrás", History: "Historial", Calendar: "Calendario", More: 'Más' },
  it: { Home: 'Home', Projects: 'Progetti', 'EYRA Feed': 'Feed EYRA', Profile: 'Profilo', Discover: 'Scopri', 'My workspace': 'Il mio spazio', Library: 'Biblioteca', Learn: 'Impara', Notes: 'Note', Files: 'File', Tasks: 'Attività', Tools: 'Strumenti', Settings: 'Impostazioni', Pricing: 'Prezzi', 'Ask EYRA': 'Chiedi a EYRA', 'EYRA Online': 'EYRA online', 'Search everything': 'Cerca tutto', 'Browse all tools': 'Tutti gli strumenti', 'Find a tool…': 'Trova uno strumento…', 'Popular workflows': 'Flussi popolari', 'Matching tools': 'Strumenti corrispondenti', 'Research workspace': 'Spazio di ricerca', 'Sign out': 'Esci', 'Signing out…': 'Uscita…', 'Close navigation menu': 'Chiudi menu', 'Open navigation menu': 'Apri menu', 'All tools': 'Tutti gli strumenti', Search: "Cerca", Menu: "Menu", Close: "Chiudi", 'My tools': "I miei strumenti", Back: "Indietro", History: "Cronologia", Calendar: "Calendario", More: 'Altro' },
  pt: { Home: 'Início', Projects: 'Projetos', 'EYRA Feed': 'Feed EYRA', Profile: 'Perfil', Discover: 'Descobrir', 'My workspace': 'Meu espaço', Library: 'Biblioteca', Learn: 'Aprender', Notes: 'Notas', Files: 'Ficheiros', Tasks: 'Tarefas', Tools: 'Ferramentas', Settings: 'Definições', Pricing: 'Preços', 'Ask EYRA': 'Perguntar à EYRA', 'EYRA Online': 'EYRA online', 'Search everything': 'Pesquisar tudo', 'Browse all tools': 'Todas as ferramentas', 'Find a tool…': 'Encontrar ferramenta…', 'Popular workflows': 'Fluxos populares', 'Matching tools': 'Ferramentas correspondentes', 'Research workspace': 'Espaço de investigação', 'Sign out': 'Terminar sessão', 'Signing out…': 'A terminar sessão…', 'Close navigation menu': 'Fechar menu', 'Open navigation menu': 'Abrir menu', 'All tools': 'Todas as ferramentas', Search: "Pesquisar", Menu: "Menu", Close: "Fechar", 'My tools': "As minhas ferramentas", Back: "Voltar", History: "Histórico", Calendar: "Calendário", More: 'Mais' },
  ar: { Home: 'الرئيسية', Projects: 'المشاريع', 'EYRA Feed': 'خلاصة EYRA', Profile: 'الملف الشخصي', Discover: 'اكتشف', 'My workspace': 'مساحتي', Library: 'المكتبة', Learn: 'تعلّم', Notes: 'الملاحظات', Files: 'الملفات', Tasks: 'المهام', Tools: 'الأدوات', Settings: 'الإعدادات', Pricing: 'الخطط', 'Ask EYRA': 'اسأل EYRA', 'EYRA Online': 'EYRA متصلة', 'Search everything': 'ابحث في كل شيء', 'Browse all tools': 'كل الأدوات', 'Find a tool…': 'ابحث عن أداة…', 'Popular workflows': 'مسارات شائعة', 'Matching tools': 'أدوات مطابقة', 'Research workspace': 'مساحة البحث', 'Sign out': 'تسجيل الخروج', 'Signing out…': 'جارٍ تسجيل الخروج…', 'Close navigation menu': 'إغلاق القائمة', 'Open navigation menu': 'فتح القائمة', 'All tools': 'كل الأدوات', Search: "بحث", Menu: "القائمة", Close: "إغلاق", 'My tools': "أدواتي", Back: "رجوع", History: "السجل", Calendar: "التقويم", More: 'المزيد' },
  zh: { Home: '首页', Projects: '项目', 'EYRA Feed': 'EYRA 动态', Profile: '个人资料', Discover: '发现', 'My workspace': '我的工作区', Library: '资料库', Learn: '学习', Notes: '笔记', Files: '文件', Tasks: '任务', Tools: '工具', Settings: '设置', Pricing: '方案', 'Ask EYRA': '询问 EYRA', 'EYRA Online': 'EYRA 在线', 'Search everything': '搜索全部', 'Browse all tools': '全部工具', 'Find a tool…': '查找工具…', 'Popular workflows': '热门流程', 'Matching tools': '匹配的工具', 'Research workspace': '研究工作区', 'Sign out': '退出登录', 'Signing out…': '正在退出…', 'Close navigation menu': '关闭菜单', 'Open navigation menu': '打开菜单', 'All tools': '全部工具', Search: "搜索", Menu: "菜单", Close: "关闭", 'My tools': "我的工具", Back: "返回", History: "历史记录", Calendar: "日历", More: '更多' },
  ja: { Home: 'ホーム', Projects: 'プロジェクト', 'EYRA Feed': 'EYRAフィード', Profile: 'プロフィール', Discover: '発見', 'My workspace': 'マイワークスペース', Library: 'ライブラリ', Learn: '学習', Notes: 'ノート', Files: 'ファイル', Tasks: 'タスク', Tools: 'ツール', Settings: '設定', Pricing: '料金', 'Ask EYRA': 'EYRAに質問', 'EYRA Online': 'EYRAオンライン', 'Search everything': 'すべて検索', 'Browse all tools': 'すべてのツール', 'Find a tool…': 'ツールを検索…', 'Popular workflows': '人気のワークフロー', 'Matching tools': '一致するツール', 'Research workspace': '研究ワークスペース', 'Sign out': 'ログアウト', 'Signing out…': 'ログアウト中…', 'Close navigation menu': 'メニューを閉じる', 'Open navigation menu': 'メニューを開く', 'All tools': 'すべてのツール', Search: "検索", Menu: "メニュー", Close: "閉じる", 'My tools': "マイツール", Back: "戻る", History: "履歴", Calendar: "カレンダー", More: 'その他' },
  ko: { Home: '홈', Projects: '프로젝트', 'EYRA Feed': 'EYRA 피드', Profile: '프로필', Discover: '탐색', 'My workspace': '내 작업공간', Library: '라이브러리', Learn: '학습', Notes: '노트', Files: '파일', Tasks: '작업', Tools: '도구', Settings: '설정', Pricing: '요금제', 'Ask EYRA': 'EYRA에게 묻기', 'EYRA Online': 'EYRA 온라인', 'Search everything': '전체 검색', 'Browse all tools': '모든 도구', 'Find a tool…': '도구 찾기…', 'Popular workflows': '인기 워크플로', 'Matching tools': '일치하는 도구', 'Research workspace': '연구 작업공간', 'Sign out': '로그아웃', 'Signing out…': '로그아웃 중…', 'Close navigation menu': '메뉴 닫기', 'Open navigation menu': '메뉴 열기', 'All tools': '모든 도구', Search: "검색", Menu: "메뉴", Close: "닫기", 'My tools': "내 도구", Back: "뒤로", History: "기록", Calendar: "캘린더", More: '더보기' },
  tr: { Home: 'Ana sayfa', Projects: 'Projeler', 'EYRA Feed': 'EYRA Akışı', Profile: 'Profil', Discover: 'Keşfet', 'My workspace': 'Çalışma alanım', Library: 'Kütüphane', Learn: 'Öğren', Notes: 'Notlar', Files: 'Dosyalar', Tasks: 'Görevler', Tools: 'Araçlar', Settings: 'Ayarlar', Pricing: 'Planlar', 'Ask EYRA': 'EYRA’ya sor', 'EYRA Online': 'EYRA çevrimiçi', 'Search everything': 'Her şeyi ara', 'Browse all tools': 'Tüm araçlar', 'Find a tool…': 'Araç bul…', 'Popular workflows': 'Popüler akışlar', 'Matching tools': 'Eşleşen araçlar', 'Research workspace': 'Araştırma çalışma alanı', 'Sign out': 'Çıkış yap', 'Signing out…': 'Çıkış yapılıyor…', 'Close navigation menu': 'Menüyü kapat', 'Open navigation menu': 'Menüyü aç', 'All tools': 'Tüm araçlar', Search: "Ara", Menu: "Menü", Close: "Kapat", 'My tools': "Araçlarım", Back: "Geri", History: "Geçmiş", Calendar: "Takvim", More: 'Diğer' },
});

export function resolveInterfaceLocale(requested) {
  if (typeof requested !== 'string' || !requested.trim()) return DEFAULT_INTERFACE_LOCALE;
  try {
    const locale = new Intl.Locale(requested.trim());
    if (INTERFACE_LOCALES.includes(locale.baseName)) return locale.baseName;
    if (INTERFACE_LOCALES.includes(locale.language)) return locale.language;
    if (ALIASES[locale.language]) return ALIASES[locale.language];
  } catch { /* Invalid locale: use the supported default. */ }
  return DEFAULT_INTERFACE_LOCALE;
}

export function getInterfaceLocale(storage = undefined) {
  try {
    if (storage === undefined && typeof window !== 'undefined') storage = window.localStorage;
    const raw = storage?.getItem('eylo_prefs');
    const storedLanguage = raw ? JSON.parse(raw)?.language : undefined;
    const browserLanguage = typeof navigator !== 'undefined' ? navigator.language : '';
    return resolveInterfaceLocale(storedLanguage || browserLanguage);
  } catch {
    return resolveInterfaceLocale(typeof navigator !== 'undefined' ? navigator.language : '');
  }
}

export function translateInterface(locale, key) {
  const resolved = resolveInterfaceLocale(locale);
  return CORE_TRANSLATIONS[resolved]?.[key] || (resolved === 'el' && Object.hasOwn(NAVIGATION_LABELS_EL, key) ? NAVIGATION_LABELS_EL[key] : '') || CORE_TRANSLATIONS.en[key] || key;
}

export function subscribeInterfaceLocale(callback) {
  if (typeof window === 'undefined') return () => {};
  const notify = () => callback(getInterfaceLocale());
  window.addEventListener('eylo:preferences', notify);
  window.addEventListener('storage', notify);
  return () => {
    window.removeEventListener('eylo:preferences', notify);
    window.removeEventListener('storage', notify);
  };
}

export function saveInterfaceLocale(language) {
  try {
    const current = JSON.parse(window.localStorage.getItem('eylo_prefs') || '{}');
    if (!current || typeof current !== 'object' || Array.isArray(current)) return false;
    window.localStorage.setItem('eylo_prefs', JSON.stringify({ ...current, language: resolveInterfaceLocale(language) }));
    window.dispatchEvent(new Event('eylo:preferences'));
    return true;
  } catch {
    return false;
  }
}
