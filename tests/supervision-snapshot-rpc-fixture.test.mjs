import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { createSupervisionSnapshotRpcFixture } from "./fixtures/supervision-snapshot-rpc.mjs";

const owner = "00000000-0000-4000-8000-000000000001";
const reviewer = "00000000-0000-4000-8000-000000000002";
const outsider = "00000000-0000-4000-8000-000000000003";
const requestId = "00000000-0000-4000-8000-000000000040";
const accepted = { id: randomUUID(), user_id: owner, recipient_id: reviewer, status: "accepted" };
const payload = { p_request_id: requestId, p_reviewer_id: reviewer, p_title: "Thesis chapter", p_content: "Author supplied content" };

function fixture({ connections = [accepted] } = {}) {
  const submissions = [];
  const handler = createSupervisionSnapshotRpcFixture({
    submissions,
    connections,
    tokens: new Map([["owner-token", owner], ["reviewer-token", reviewer], ["outsider-token", outsider]]),
    makeId: randomUUID,
    now: () => "2026-12-04T00:00:00.000Z",
  });
  return { handler, submissions };
}

test("successful submission stores authenticated ownership, accepted reviewer authorization, and request identity", async () => {
  const { handler, submissions } = fixture();
  const result = await handler({ body: payload, authorization: "Bearer owner-token" });
  assert.equal(result.status, 200);
  assert.equal(result.body.user_id, owner);
  assert.equal(result.body.reviewer_id, reviewer);
  assert.equal(result.body.request_id, requestId);
  assert.equal(result.body.authorization_connection_id, accepted.id);
  assert.equal(submissions.length, 1);
});

test("retry after lost response returns the committed snapshot without duplicating it", async () => {
  const { handler, submissions } = fixture();
  const first = await handler({ body: payload, authorization: "Bearer owner-token" });
  const retry = await handler({ body: payload, authorization: "Bearer owner-token" });
  assert.equal(retry.body.id, first.body.id);
  assert.equal(submissions.length, 1);
});

test("reusing a request identity with changed content is rejected without changing the saved snapshot", async () => {
  const { handler, submissions } = fixture();
  const first = await handler({ body: payload, authorization: "Bearer owner-token" });
  const conflict = await handler({ body: { ...payload, p_content: "Changed payload" }, authorization: "Bearer owner-token" });
  assert.equal(conflict.status, 400);
  assert.equal(conflict.body.code, "22023");
  assert.equal(submissions.length, 1);
  assert.equal(submissions[0].content, first.body.content);
});

test("anonymous, unauthorized reviewer, and unaccepted reviewer access fail without persistence", async () => {
  const { handler, submissions } = fixture({ connections: [] });
  const anonymous = await handler({ body: payload, authorization: undefined });
  const unauthorized = await handler({ body: { ...payload, p_reviewer_id: outsider }, authorization: "Bearer owner-token" });
  const reviewerCannotSubmitForAuthor = await handler({ body: payload, authorization: "Bearer reviewer-token" });
  assert.equal(anonymous.body.code, "42501");
  assert.equal(unauthorized.body.code, "42501");
  assert.equal(reviewerCannotSubmitForAuthor.body.code, "42501");
  assert.equal(submissions.length, 0);
});

test("concurrent retries converge on one stored request identity", async () => {
  const { handler, submissions } = fixture();
  const results = await Promise.all(Array.from({ length: 8 }, () => handler({ body: payload, authorization: "Bearer owner-token" })));
  assert.equal(new Set(results.map((result) => result.body.id)).size, 1);
  assert.equal(submissions.length, 1);
});
