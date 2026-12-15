const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TOOLS = new Set(['project.create', 'library.save_paper']);

/** @param {{request?: unknown, approvalToken?: unknown, expectedUserId?: unknown, expectedTool?: unknown}} [input] */
export function validEyraApprovalInput({ request, approvalToken, expectedUserId, expectedTool } = {}) {
  return typeof expectedUserId === 'string' && UUID.test(expectedUserId)
    && typeof expectedTool === 'string' && TOOLS.has(expectedTool)
    && typeof request === 'string' && Boolean(request.trim()) && request.length <= 2000
    && typeof approvalToken === 'string' && approvalToken.length <= 16000
    && /^[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+$/.test(approvalToken);
}

// A successful HTTP status or execution ID alone is not a write receipt.
export function validEyraApprovalReceipt(result, expectedTool) {
  return TOOLS.has(expectedTool) && result?.status === 'completed'
    && typeof result.run_id === 'string' && UUID.test(result.run_id)
    && result.action?.tool === expectedTool && result.action.status === 'succeeded'
    && typeof result.action.record_id === 'string' && UUID.test(result.action.record_id);
}
