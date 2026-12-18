import { protectedApiFetch } from '@/lib/protected-api';
import { readProtectedJson } from './auth/sessionRequest.mjs';
import { applyFundingRanking } from './funding-ranking.mjs';
import { readFundingSourceBundle } from './funding-source-contract.mjs';

export { applyFundingRanking } from './funding-ranking.mjs';

export class FundingRequestError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'FundingRequestError';
    this.status = status;
  }
}


export async function searchFundingOpportunities(query, limit = 12, options = {}, expectedUserId = undefined) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) throw new FundingRequestError('Describe the funding you want to find.', 400);

  const params = new URLSearchParams({
    q: cleanQuery,
    limit: String(Math.min(15, Math.max(1, Number(limit) || 12))),
  });

  const response = await protectedApiFetch(`/api/opportunities?${params}`, options, expectedUserId);
  const result = await readProtectedJson(response);

  if (!response.ok) {
    throw new FundingRequestError(
      result.error || 'The official funding search did not complete.',
      response.status,
    );
  }

  try {
    readFundingSourceBundle(result);
  } catch {
    throw new FundingRequestError('Funding source coverage was not confirmed.', 502);
  }
  return result;
}
