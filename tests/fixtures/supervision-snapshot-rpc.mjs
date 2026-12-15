const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Test-only model of public.submit_supervision_snapshot's authenticated SQL contract. */
export function createSupervisionSnapshotRpcFixture({
  submissions,
  connections,
  tokens,
  makeId,
  now = () => new Date().toISOString(),
}) {
  return async function submit({ body, authorization }) {
    const ownerId = tokens.get(authorization?.replace(/^Bearer\s+/i, ""));
    if (!ownerId) return failure("42501", "Authentication required", 401);

    const { p_request_id: requestId, p_reviewer_id: reviewerId, p_title: title, p_content: content } = body ?? {};
    if (!UUID.test(requestId ?? "") || !UUID.test(reviewerId ?? ""))
      return failure("22023", "A valid request ID and reviewer are required", 400);
    if (typeof title !== "string" || title.trim().length < 1 || title.trim().length > 200 ||
        typeof content !== "string" || content.trim().length < 1 || content.trim().length > 50000)
      return failure("22023", "The manuscript title or content is invalid", 400);

    const existing = submissions.find((row) => row.user_id === ownerId && row.request_id === requestId);
    if (existing) {
      if (existing.reviewer_id !== reviewerId || existing.title !== title || existing.content !== content)
        return failure("22023", "The submission retry key belongs to different content", 400);
      return { status: 200, body: existing };
    }

    const connection = connections.find((row) => row.status === "accepted" &&
      ((row.user_id === ownerId && row.recipient_id === reviewerId) ||
       (row.recipient_id === ownerId && row.user_id === reviewerId)));
    if (!connection) return failure("42501", "Active accepted connection required", 403);

    const timestamp = now();
    const row = {
      id: makeId(), user_id: ownerId, reviewer_id: reviewerId, title, content,
      request_id: requestId, authorization_connection_id: connection.id,
      created_date: timestamp, updated_date: timestamp,
    };
    submissions.push(row);
    return { status: 200, body: row };
  };
}

function failure(code, message, status) {
  return { status, body: { code, message } };
}
