// @ts-nocheck
import { applyCors } from '../../src/lib/api-cors.mjs';
import { runResearchPipeline } from '../../server/research/pipeline.mjs';

export default async function handler(request, response) {
  if (applyCors(request, response, ['POST'])) return;
  response.setHeader('Cache-Control', 'private, no-store');
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ error: 'Method not allowed.' });
  }
  const authorization = request.headers?.authorization;
  if (typeof authorization !== 'string' || !/^Bearer\s+\S+$/.test(authorization)) {
    return response.status(401).json({ error: 'Authentication required.', code: 'AUTH_REQUIRED' });
  }
  try {
    const result = await runResearchPipeline({
      query: request.body?.query,
      authorization,
      requestHeaders: request.headers,
    });
    return response.status(200).json(result);
  } catch (error) {
    const status = Number(error?.status) || (error?.code === 'AUTH_REQUIRED' ? 401 : 500);
    if (status >= 500) console.error('EYLO_RESEARCH_PIPELINE_FAILED', { code: error?.code || 'PIPELINE_FAILED' });
    return response.status(status).json({
      error: status === 500 ? 'Research pathway could not be completed. Retry without losing the source warnings.' : (error?.message || 'Research request failed.'),
      code: error?.code || 'PIPELINE_FAILED',
    });
  }
}
