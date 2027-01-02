/** Words used by connected papers and the citation map. */
export const CITATION_COPY = Object.freeze({
  en: {
    open: 'Connected papers', hide: 'Hide connected papers', region: title => `Papers connected to ${title}`, type: 'Type of connection', view: 'View', list: 'List', map: 'Map',
    references: 'It cites', cited_by: 'Cited by', related: 'Related',
    emptyReferences: 'OpenAlex lists no references for this paper.', emptyCited: 'OpenAlex lists no papers citing this one yet.', emptyRelated: 'OpenAlex lists no related papers.', emptyMap: 'OpenAlex lists no connected papers with a year, so there is nothing to draw.',
    busy: 'The citation index is busy. Wait a moment and try again.', failed: 'Connected papers could not be loaded.', retry: 'Try again', newTab: '(opens in a new tab)', noYear: 'Year not recorded', cited: count => `Cited ${count} times`, retracted: 'Retracted',
    save: 'Save', saving: 'Saving…', saved: 'Saved', saveLabel: title => `Save ${title}`, loading: 'Looking up citations…', more: 'Show more', note: 'Most cited first, from OpenAlex. Coverage varies by field and year.',
    mapLabel: title => `Citation map of ${title}`, thisPaper: 'This paper', yearAxis: 'Year', countAxis: 'Times cited', choose: 'Choose a point to see the paper.',
    mapNote: 'Up to 20 of the most cited papers for each type, from OpenAlex. Points that would overlap are moved slightly.', leftOut: count => `${count} without a year or without room are only in the list.`, seedNoYear: 'This paper has no year in your Library, so it is not drawn.',
  },
  el: {
    open: 'Συνδεδεμένα papers', hide: 'Απόκρυψη συνδεδεμένων', region: title => `Papers που συνδέονται με: ${title}`, type: 'Είδος σύνδεσης', view: 'Προβολή', list: 'Λίστα', map: 'Χάρτης',
    references: 'Παραθέτει', cited_by: 'Το παραθέτουν', related: 'Σχετικά',
    emptyReferences: 'Το OpenAlex δεν έχει αναφορές για αυτό το paper.', emptyCited: 'Το OpenAlex δεν έχει ακόμη papers που το παραθέτουν.', emptyRelated: 'Το OpenAlex δεν έχει σχετικά papers.', emptyMap: 'Το OpenAlex δεν έχει συνδεδεμένα papers με έτος, οπότε δεν υπάρχει κάτι να σχεδιαστεί.',
    busy: 'Ο κατάλογος αναφορών είναι απασχολημένος. Περίμενε λίγο και δοκίμασε ξανά.', failed: 'Δεν φορτώθηκαν τα συνδεδεμένα papers.', retry: 'Δοκίμασε ξανά', newTab: '(ανοίγει σε νέα καρτέλα)', noYear: 'Χωρίς έτος', cited: count => `Αναφορές: ${count}`, retracted: 'Έχει αποσυρθεί',
    save: 'Αποθήκευση', saving: 'Αποθηκεύεται…', saved: 'Αποθηκεύτηκε', saveLabel: title => `Αποθήκευση: ${title}`, loading: 'Αναζήτηση αναφορών…', more: 'Περισσότερα', note: 'Πρώτα όσα έχουν τις περισσότερες αναφορές, από το OpenAlex. Η κάλυψη διαφέρει ανά πεδίο και έτος.',
    mapLabel: title => `Χάρτης αναφορών: ${title}`, thisPaper: 'Αυτό το paper', yearAxis: 'Έτος', countAxis: 'Αναφορές', choose: 'Διάλεξε ένα σημείο για να δεις το paper.',
    mapNote: 'Έως 20 από τα papers με τις περισσότερες αναφορές για κάθε είδος, από το OpenAlex. Σημεία που θα έπεφταν το ένα πάνω στο άλλο μετακινούνται λίγο.', leftOut: count => `${count} χωρίς έτος ή χωρίς χώρο φαίνονται μόνο στη λίστα.`, seedNoYear: 'Αυτό το paper δεν έχει έτος στη Βιβλιοθήκη σου, γι’ αυτό δεν σχεδιάζεται.',
  },
});
