// A positive write request is necessary, never sufficient for authorization.
// Unknown languages and ambiguous phrasing require an explicit supported action.
const denied = () => ({ project: false, paper: false });
export function requestedEyraWrites(request) {
  if (typeof request !== 'string' || request.length > 2000) return denied();
  const text = request.normalize('NFC').toLowerCase().trim();
  if (!text || /["“”«»`]|[\u202a-\u202e\u2066-\u2069]/u.test(text)) return denied();
  if (/\b(?:don't|don’t|do not|never|should not|shouldn't|shouldn’t|if|hypothetically|suppose|imagine|whether|without)\b/u.test(text)
    || /(?:^|[^\p{L}])(?:μην|μη|δεν|αν|εάν|υποθετικά|min|den|an|ean|ypothetika|xoris|choris)(?=$|[^\p{L}])/u.test(text)) return denied();
  // Require a direct imperative (or polite imperative), not a noun or a
  // mention of an action. A conjunction can introduce another direct action.
  const clauses = text.split(/(?:[.!;\n]+|\b(?:and|then|kai|meta)\b|(?:^|\s)και\s)/u);
  const project = clauses.some(clause => /^(?:\s*(?:please|παρακαλώ|parakalo)\s*[,]?\s*)?\s*(?:create|make|start|set up|open)\s+.{0,100}\bproject\b/u.test(clause)
    || /^(?:\s*(?:παρακαλώ|parakalo)\s*[,]?\s*)?\s*(?:δημιούργησε|δημιουργησε|δημιουργήστε|δημιουργηστε|φτιάξε|φτιαξε|άνοιξε|ανοιξε)\s+.{0,100}(?:έργο|πρότζεκτ)/u.test(clause)
    || /^(?:\s*parakalo\s*[,]?\s*)?\s*(?:dimiourgise|dimiourgese|ftiaxe|anoixe)\s+.{0,100}\b(?:ergo|protzekt|project)\b/u.test(clause));
  const paper = clauses.some(clause => /^(?:\s*please\s*[,]?\s*)?\s*(?:save|add|put|store)\s+.{0,100}\b(?:paper|article|publication)\b/u.test(clause)
    || /^(?:\s*παρακαλώ\s*[,]?\s*)?\s*(?:αποθήκευσε|αποθηκευσε|αποθηκεύστε|αποθήκευσέ)\s+.{0,100}(?:άρθρο|δημοσίευση|εργασία)/u.test(clause)
    || /^(?:\s*parakalo\s*[,]?\s*)?\s*(?:apothikeuse|apothikefse|apothikefste)\s+.{0,100}\b(?:arthro|dimosiefsi|ergasia|paper|article)\b/u.test(clause));
  return { project, paper };
}
