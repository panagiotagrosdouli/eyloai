/** Clear researcher discovery state that may contain account-specific profile or CV data. */
export function clearResearcherSessionState(setters) {
  setters.setQuery('');
  setters.setProfile(null);
  setters.setCvText('');
  setters.setCvName('');
  setters.setCvError('');
  setters.setProfileMatching(false);
  setters.setResults([]);
  setters.setLoading(false);
  setters.setHasSearched(false);
  setters.setSearchError('');
  setters.setSearchPlan(null);
  setters.setLastRefreshed(null);
  setters.setPage(1);
  setters.setHasMore(false);
  setters.setOutreachResearcher(null);
  setters.setOutreachDraft('');
  setters.setCopyStatus('');
  setters.setEvidence({});
}
