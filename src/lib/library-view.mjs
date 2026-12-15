const COLLECTIONS = ['SavedPaper', 'SavedResearcher', 'SavedOpportunity'];
const NAMES = ['papers', 'researchers', 'opportunities'];
const COLLECTION_BY_KEY = Object.freeze({
  papers: 'SavedPaper',
  researchers: 'SavedResearcher',
  opportunities: 'SavedOpportunity',
});
export const LIBRARY_PAGE_SIZE = 100;
export const LIBRARY_PROJECT_PICKER_LIMIT = 1000;

async function readCollectionPage({ entities, ownerId, projectId, collection, offset = 0, verifyProject = true }) {
  if (!ownerId) throw new Error('Sign in to load your Library.');
  const entityName = COLLECTION_BY_KEY[collection];
  if (!entityName) throw new Error('Choose a valid Library collection.');
  if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('Choose a valid Library page.');
  if (projectId && verifyProject) {
    const project = await entities.Project.get(projectId, ownerId);
    if (project?.id !== projectId) throw new Error('The requested project could not be verified.');
  }
  const result = projectId
    ? await entities[entityName].filterPage({ project_id: projectId }, '-created_date', LIBRARY_PAGE_SIZE, offset, ownerId)
    : await entities[entityName].listPage('-created_date', LIBRARY_PAGE_SIZE, offset, ownerId);
  if (!result || !Array.isArray(result.items) || typeof result.hasMore !== 'boolean'
    || result.items.length > LIBRARY_PAGE_SIZE || (result.hasMore && !result.items.length)
    || (projectId && result.items.some(row => row?.project_id !== projectId))) {
    throw new Error('The Library collection could not be verified for this project.');
  }
  return result;
}

export function loadLibraryCollectionPage(options) {
  return readCollectionPage(options);
}

/** Resolve explicit private targets before loading the first owner-scoped Library page.
 * Project filtering happens in the database before pagination.
 */
export async function loadLibraryView({ entities, ownerId, projectId = '', paperId = '' }) {
  if (!ownerId) throw new Error('Sign in to load your Library.');
  const project = projectId ? await entities.Project.get(projectId, ownerId) : null;
  if (projectId && project?.id !== projectId) throw new Error('The requested project could not be verified.');
  const readCollection = async (name, index) => {
    if (index === 0 && paperId) {
      const paper = await entities.SavedPaper.get(paperId, ownerId);
      if (paper?.id !== paperId || (projectId && paper.project_id !== projectId)) {
        throw new Error('The requested publication is unavailable in this view.');
      }
      return { items: [paper], hasMore: false };
    }
    return readCollectionPage({
      entities, ownerId, projectId, collection: NAMES[index], offset: 0, verifyProject: false,
    });
  };
  const results = await Promise.allSettled([
    ...COLLECTIONS.map(readCollection),
    entities.Project.list('-updated_date', LIBRARY_PROJECT_PICKER_LIMIT, ownerId),
  ]);
  const pages = results.slice(0, 3).map(result => result.status === 'fulfilled' ? result.value : { items: [], hasMore: false });
  const failedCollections = NAMES.filter((_, index) => results[index].status === 'rejected');
  const projectResult = results[3];
  const projectsLoaded = projectResult.status === 'fulfilled';
  const recentProjects = projectResult.status === 'fulfilled' ? projectResult.value : [];
  const projects = project && !recentProjects.some(item => item.id === project.id) ? [project, ...recentProjects] : recentProjects;
  const notices = [];
  if (failedCollections.length) notices.push(`${failedCollections.length} saved collection${failedCollections.length === 1 ? '' : 's'} could not be loaded`);
  if (!projectsLoaded) notices.push('project links could not be loaded');
  return {
    papers: pages[0].items, researchers: pages[1].items, opportunities: pages[2].items,
    hasMore: Object.fromEntries(NAMES.map((name, index) => [name, pages[index].hasMore])),
    nextOffsets: Object.fromEntries(NAMES.map((name, index) => [name, pages[index].items.length])),
    projects, project, projectsLoaded, failedCollections,
    notice: notices.length ? `${notices.join('; ')}. Available records remain usable. Please retry when the connection recovers.` : '',
  };
}
