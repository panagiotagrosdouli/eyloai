// Scholarly indexes are mostly English. These stems turn the topic words of a
// Greek question into English search terms without sending the question to an
// AI model first. Longer stems win, so phrases and near-homographs stay apart.
const PHRASES = [
  ['τεχνητη\\S* νοημοσυν', 'artificial intelligence'], ['μηχανικη\\S* μαθηση', 'machine learning'],
  ['βαθια\\S* μαθηση', 'deep learning'], ['ενισχυτικη\\S* μαθηση', 'reinforcement learning'],
  ['νευρωνικ\\S* δικτυ', 'neural networks'], ['μεγαλ\\S* γλωσσικ\\S* μοντελ', 'large language models'],
  ['επεξεργασια\\S* φυσικης γλωσσας', 'natural language processing'], ['υπολογιστικη\\S* οραση', 'computer vision'],
  ['κλιματικ\\S* αλλαγ', 'climate change'], ['ανανεωσιμ\\S* πηγ\\S*(?: ενεργειας)?', 'renewable energy'],
  ['δημοσια\\S* υγεια', 'public health'], ['ψυχικη\\S* υγεια', 'mental health'],
  ['σακχαρωδ\\S* διαβητ', 'diabetes'], ['καρδιαγγειακ\\S* νοσ', 'cardiovascular disease'],
  ['κοινωνικ\\S* δικτυ', 'social networks'], ['μεσ\\S* κοινωνικης δικτυωσης', 'social media'],
  ['αυτονομ\\S* οχημ', 'autonomous vehicles'], ['κυβερνο\\s?ασφαλει', 'cybersecurity'],
  ['τεχνολογι\\S* εφοδιαστικης αλυσιδας|εφοδιαστικ\\S* αλυσιδ', 'supply chain'],
  ['μεσογειακ\\S* διατροφ|μεσογειακ\\S* διαιτ', 'mediterranean diet'], ['ποσιμ\\S* νερ', 'drinking water'], ['φυσικη\\S* δραστηριοτητ', 'physical activity'],
  ['σωματικ\\S* βαρ', 'body weight'], ['αρτηριακ\\S* πιεσ', 'blood pressure'], ['καρδιακ\\S* ανεπαρκει', 'heart failure'], ['εγκεφαλικ\\S* επεισοδι', 'stroke'],
  ['εντερικ\\S* μικροβι', 'gut microbiome'], ['κλινικ\\S* δοκιμ', 'clinical trials'], ['εξ αποστασεως εκπαιδευσ|τηλεκπαιδευσ', 'distance education'], ['ποιοτητα\\S* ζωησ', 'quality of life'],
  ['οθον\\S* κινητ|εξυπν\\S* κινητ', 'smartphone'], ['αγορα\\S* εργασιασ', 'labour market'],
];

const STEMS = Object.entries({
  ρομποτ: 'robotics', αλγοριθμ: 'algorithms', τεχνολογ: 'technology', πληροφορικ: 'informatics', υπολογιστ: 'computer',
  λογισμικ: 'software', δεδομεν: 'data', δικτυ: 'networks', αισθητηρ: 'sensors', πλοηγησ: 'navigation', χαρτογραφ: 'mapping',
  εντοπισμ: 'localization', προβλεψ: 'prediction', τροχι: 'trajectory', αβεβαιοτητ: 'uncertainty', βελτιστοποι: 'optimization',
  προσομοιωσ: 'simulation', μοντελ: 'models', ταξινομησ: 'classification', αναγνωρισ: 'recognition', αυτοματ: 'automation',
  κβαντ: 'quantum', φυσικ: 'physics', χημει: 'chemistry', χημικ: 'chemical', βιολογ: 'biology', γενετικ: 'genetics', γονιδι: 'gene',
  πρωτειν: 'protein', κυτταρ: 'cells', βακτηρι: 'bacteria', ιων: 'viruses', αντιβιοτικ: 'antibiotics', εμβολι: 'vaccines',
  καρκιν: 'cancer', διαβητ: 'diabetes', υπερτασ: 'hypertension', παχυσαρκ: 'obesity', αλτσχαιμερ: 'alzheimer', ανοι: 'dementia',
  καρδι: 'cardiac', εγκεφαλ: 'brain', νευρ: 'neural', νευροεπιστημ: 'neuroscience', υπν: 'sleep', μνημ: 'memory', ανακλησ: 'recall',
  αγχ: 'anxiety', καταθλιψ: 'depression', στρες: 'stress', αυτισμ: 'autism', ψυχολογ: 'psychology', ψυχιατρ: 'psychiatry',
  ασθεν: 'patients', νοσοκομ: 'hospital', θεραπει: 'therapy', φαρμακ: 'drug', διαγνωσ: 'diagnosis', χειρουργ: 'surgery',
  νοσηλευτ: 'nursing', ιατρικ: 'medical', υγει: 'health', διατροφ: 'nutrition', ασκησ: 'exercise', γηρανσ: 'ageing', ηλικιωμεν: 'older adults',
  παιδι: 'children', εφηβ: 'adolescents', γυναικ: 'women', εγκυμοσυν: 'pregnancy', πανδημ: 'pandemic', επιδημιολογ: 'epidemiology',
  εκπαιδευσ: 'education', εκπαιδευτικ: 'educational', μαθησ: 'learning', μαθητ: 'students', φοιτητ: 'university students', διδασκαλ: 'teaching',
  σχολει: 'school', γλωσσ: 'language', κοινων: 'social', οικονομ: 'economics', πολιτικ: 'policy', επιχειρησ: 'business', εργασιακ: 'workplace',
  εργαζομεν: 'employees', ανισοτητ: 'inequality', μεταναστευσ: 'migration', φυλ: 'gender', δικαιοσυν: 'justice', νομοθεσ: 'legislation',
  ιστορι: 'history', αρχαιολογ: 'archaeology', φιλοσοφ: 'philosophy', ηθικ: 'ethics', τουρισμ: 'tourism', πολιτισμ: 'culture',
  κλιμα: 'climate', περιβαλλον: 'environment', ρυπανσ: 'pollution', μικροπλαστικ: 'microplastics', νερο: 'water', θαλασσ: 'marine',
  ωκεαν: 'ocean', βιοποικιλοτητ: 'biodiversity', δασ: 'forest', πυρκαγι: 'wildfire', σεισμ: 'earthquake', γεωργ: 'agriculture',
  ενεργει: 'energy', ηλιακ: 'solar', αιολικ: 'wind', υδρογον: 'hydrogen', μπαταρι: 'batteries', υλικ: 'materials', νανο: 'nanotechnology',
  κατασκευ: 'construction', μεταφορ: 'transport', οχημα: 'vehicles', οχηματ: 'vehicles', κυκλοφορ: 'traffic', πεζ: 'pedestrian', αεροναυ: 'aerospace',
  διαστημ: 'space', ασφαλει: 'safety', ιδιωτικοτητ: 'privacy', αποτελεσματικοτητ: 'effectiveness', επιδρασ: 'effects', επιπτωσ: 'impact',
  παραγοντ: 'factors', προληψ: 'prevention', αξιολογησ: 'evaluation', καινοτομ: 'innovation', βιωσιμοτητ: 'sustainability', βιωσιμ: 'sustainable',
  ενηλικ: 'adults', βρεφ: 'infants', νεογν: 'newborn', νεοι: 'young people', νεων: 'young people', ανδρ: 'men', γονε: 'parents', οικογενει: 'family', δασκαλ: 'teachers', καταναλωτ: 'consumers',
  κινδυν: 'risk', θνησιμοτητ: 'mortality', θνητοτητ: 'mortality', επιβιωσ: 'survival', συμπτωμ: 'symptoms', λοιμωξ: 'infection', φλεγμον: 'inflammation', πονο: 'pain', πονω: 'pain', πονου: 'pain', τραυμ: 'trauma', καπνισμ: 'smoking', αλκοολ: 'alcohol',
  καρδιαγγειακ: 'cardiovascular', αναπνευστικ: 'respiratory', πνευμον: 'lung', ηπατ: 'liver', νεφρ: 'kidney', μαστου: 'breast', μαστο: 'breast', μαστιχ: 'mastic', δερματ: 'skin', οστε: 'bone', μυικ: 'muscle', εντερ: 'gut', μικροβι: 'microbiome', ορμον: 'hormones', ινσουλιν: 'insulin', βιταμιν: 'vitamin', χοληστερ: 'cholesterol',
  καφε: 'coffee', ζαχαρ: 'sugar', τροφιμ: 'food', διαιτ: 'diet', νηστει: 'fasting', αθλητ: 'athletes', προπονησ: 'training', διαλογισμ: 'meditation', μουσικ: 'music',
  γνωστικ: 'cognitive', προσοχ: 'attention', συναισθημ: 'emotion', μοναξι: 'loneliness', εξαρτησ: 'addiction', συμπεριφορ: 'behavior', κινητρ: 'motivation', επιδοσ: 'performance', παραγωγικοτητ: 'productivity', αναγνωσ: 'reading', εξετασ: 'examination',
  ανιχνευ: 'detection', μετρησ: 'measurement', αποβλητ: 'waste', ανακυκλωσ: 'recycling', πλαστικ: 'plastic', εκπομπ: 'emissions', ανθρακ: 'carbon', ξηρασ: 'drought', πλημμυρ: 'flood', εδαφ: 'soil', φυτ: 'plants', ζωα: 'animals', ζωων: 'animals', ελαιολαδ: 'olive oil',
  ψυχοθεραπει: 'psychotherapy', οστεοπορωσ: 'osteoporosis', ελλαδ: 'greece', ελληνικ: 'greek', ευρωπ: 'europe', κυπρ: 'cyprus', τεχνητ: 'artificial', νοημοσυν: 'intelligence', κλιματικ: 'climate', αλλαγ: 'change', κοινωνι: 'society', πολεμ: 'war', πολεοδομ: 'urban planning', πολη: 'cities', πολεων: 'urban', στεγασ: 'housing', αρχιτεκτον: 'architecture', τεχν: 'art', λογοτεχν: 'literature', θρησκ: 'religion', οικογεν: 'family',
  τηλεργασι: 'remote work', εργασι: 'work', ανεργι: 'unemployment', πληθωρισμ: 'inflation', φτωχει: 'poverty', εισοδημ: 'income', δημοκρατι: 'democracy', εκλογ: 'elections', παραπληροφορησ: 'misinformation', εμπιστοσυν: 'trust', διαδικτυ: 'internet',
}).sort(([left], [right]) => right.length - left.length);

const GREEK_STOP = new Set(('ο η το οι τα του της των τον την τη στο στη στην στον στους στις στα σε με για απο προς κατα μετα χωρις ως αν να θα και κι η ειτε ουτε αλλα ομως οτι πως που ποιο ποια ποιος ποιοι ποιες τι γιατι ποτε '
  + 'ειναι ηταν εχει εχουν εχω υπαρχει υπαρχουν μπορει μπορεις μπορω θελω θελεις πρεπει κανει κανω ενα μια ενας εναν μιας ενος δυο τρεις τρια αυτο αυτη αυτα αυτες αυτος μου σου μας σας τους τις '
  + 'απαντησε απαντηση εξηγησε εξηγησ πες δειξε δωσε βρες γραψε κανε ψαξε αναζητησε συγκρινε περιεγραψε συνοψισε βοηθησε παρακαλω προτασεις προταση λογια συντομα αναλυτικα απλα ελληνικα αγγλικα σχετικα σχετικες σχετικη προσφατες προσφατα προσφατη νεες νεα '
  + 'βελτιωνει βελτιωνουν βελτιωσει βοηθα βοηθαει βοηθουν μειωνει μειωνουν μειωσει αυξανει αυξανουν αυξησει επηρεαζει επηρεαζουν επηρεασει προκαλει προκαλουν συνδεεται συνδεονται σχετιζεται σχετιζονται σχεση ρολος ρολο αλλαζει αλλαζουν λειτουργει λειτουργουν χρησιμοποιουμε χρησιμοποιειται χρηση μεταξυ αναμεσα καλυτερη καλυτερο καλυτερα καλυτερος καλυτερες αποτελεσματικη αποτελεσματικο αποτελεσματικα αποτελεσματικες '
  + 'γραψω γραψει γραφω εργασια εργασιεσ πτυχιακη διπλωματικη ξεκινησω ξεκιναω αρχισω χρειαζομαι ψαχνω κανεις φτιαξε φτιαξω θελει περιληψη ευρηματα ευρηματων αποτελεσματα αποτελεσματων ποσο ποσα ποσοι ποσες πηγη πηγες πηγων πινακα πινακας πινακες μικρο μεγαλο '
  + 'κενα κενο υπαρξη τελευταια τελευταιες τελευταιων προσφατων βασικα βασικες κυρια κυριες κατι καποια καποιες καποιο λιγα λιγες επισης ακομα ακομη τοτε οταν οπου ποσοστο δυνατον αληθεια ισχυει πραγματι σημερα βρεις '
  + 'λεει λενε δειχνουν δειχνει αναφερουν ξερουμε γνωριζουμε πιο πολυ ολα ολες καλα').split(' '));

const plain = value => String(value || '').toLocaleLowerCase('el').normalize('NFD').replace(/\p{M}/gu, '').replace(/ς/gu, 'σ');
const isGreek = word => /\p{Script=Greek}/u.test(word);
const STOP_KEYS = new Set([...GREEK_STOP].map(plain));
const STEM_KEYS = STEMS.map(([stem, english]) => [plain(stem), english]);
/** @type {Array<{ pattern: RegExp, english: string }>} */
const PHRASE_KEYS = PHRASES.map(([pattern, english]) => ({ pattern: new RegExp(`(?<!\\p{L})(?:${pattern.replace(/ς/gu, 'σ')})\\p{L}*`, 'gu'), english }));


// Greek typed with Latin letters has no single spelling. Both sides are reduced
// to how they sound, so "ypnos", "upnos" and "ipnos" all meet "ύπνος".
const collapse = value => value.replace(/(.)\1+/g, '$1');
const greekSound = value => collapse(plain(value).replace(/ου/g, 'U').replace(/ει|οι|υι/g, 'i').replace(/αι/g, 'e').replace(/([αε])υ/g, '$1v').replace(/μπ/g, 'b').replace(/ντ/g, 'd').replace(/γ[κγ]/g, 'g')
  .replace(/[α-ω]/g, letter => ({ α: 'a', β: 'v', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'i', θ: 'T', ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'X', ο: 'o', π: 'p', ρ: 'r', σ: 's', τ: 't', υ: 'i', φ: 'f', χ: 'X', ψ: 'P', ω: 'o' })[letter]));
const latinSound = (value, th) => collapse(value.toLowerCase().replace(/8/g, 'T').replace(/th/g, th).replace(/ch|ks|x|3/g, 'X').replace(/ph/g, 'f').replace(/ps/g, 'P').replace(/ou/g, 'U').replace(/ei|oi/g, 'i').replace(/ai/g, 'e').replace(/([ae])[uy]/g, '$1v')
  .replace(/mp/g, '\u0001').replace(/b/g, 'v').replace(/\u0001/g, 'b').replace(/nt/g, 'd').replace(/g[kg]/g, 'g').replace(/[hyu]/g, 'i').replace(/w/g, 'o').replace(/c/g, 'k').replace(/j/g, 'X'));
const SOUND_STEMS = STEM_KEYS.map(([stem, english]) => [greekSound(stem), english]).filter(([sound]) => sound.length > 2).sort(([left], [right]) => right.length - left.length);
const SOUND_STOP = new Set([...STOP_KEYS, 'αρθρα', 'αρθρο', 'μελετη', 'μελετεσ', 'ερευνα', 'ερευνεσ'].map(greekSound));
// Small words that Greek has and English, Spanish, French and Italian questions do not.
const GREEKLISH_MARK = /^(?:kai|gia|pws|stin|sthn|stis|stous|toys|tous|einai|eine|poia|poio|poies|poy|pou|apo|mou|moy|sou|soy|thn|tin|tis|ths|twn|ston|stous|stoys|8elw|thelw|thelo|vres|bres|epireazei|ephreazei|boithaei|voithaei|veltiwnei|beltiwnei|meletes|erevnes|ereunes|arthra)$/i;

function greeklishTopicTerms(content, known) {
  const words = String(content || '').match(/[\p{L}\p{N}][\p{L}\p{N}-]*/gu) || [];
  if (words.filter(word => GREEKLISH_MARK.test(word)).length < 2) return null;
  const terms = [];
  let missed = 0;
  for (const word of words) {
    const generic = known(word.toLowerCase());
    if (generic) { terms.push(generic); continue; }
    // "th" is theta for some writers and "τη" for others.
    const sounds = [latinSound(word, 'ti'), latinSound(word, 'T')];
    if (sounds[0].length < 3 || /^\d+$/.test(word) || sounds.some(sound => SOUND_STOP.has(sound)) || GREEKLISH_MARK.test(word)) continue;
    const match = SOUND_STEMS.find(([stem]) => sounds.some(sound => sound.startsWith(stem)));
    if (match) terms.push(match[1]); else missed += 1;
  }
  return !terms.length || missed >= terms.length ? null : [...new Set(terms.join(' ').split(/\s+/))].join(' ');
}

/**
 * English topic terms of a question written in Greek, or null when the text has
 * no Greek or too little of its topic is covered to replace the original words.
 * `known` maps whole words that the caller already translates.
 * @param {string} content @param {(word: string) => string | undefined} [known]
 */
export function greekTopicTerms(content, known = () => undefined) {
  let text = plain(content);
  if (!/\p{Script=Greek}{3,}/u.test(text)) return greeklishTopicTerms(content, known);
  for (const { pattern, english } of PHRASE_KEYS) text = text.replace(pattern, ` ${english} `);
  const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}-]*/gu) || [];
  const terms = [];
  let topical = 0;
  let missed = 0;
  for (const word of words) {
    if (/^\d{1,2}$/.test(word)) continue;
    if (!isGreek(word)) { terms.push(word); topical += 1; continue; }
    if (word.length < 3 || STOP_KEYS.has(word)) continue;
    const generic = known(word);
    if (generic) { terms.push(generic); continue; }
    const match = STEM_KEYS.find(([stem]) => word.startsWith(stem));
    if (match) { terms.push(match[1]); topical += 1; } else missed += 1;
  }
  if (!topical || missed >= topical) return null;
  return [...new Set(terms.join(' ').split(/\s+/))].join(' ');
}
