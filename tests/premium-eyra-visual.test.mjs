import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');
test('EYRA uses one history rail and separate scrollable transcript with unchanged real controls', () => {
  const ui = read('components/eyra/EyraCommandCenter.jsx');
  const css = read('components/layout/premium-workspace.css');
  assert.equal((ui.match(/className="premium-eyra-history"/g)||[]).length, 1);
  assert.ok(ui.indexOf('premium-eyra-history"') < ui.indexOf('premium-eyra-transcript'));
  for (const marker of ['onClick={exportConversation}', 'allowWorkspaceActions', '<EyraAgentRunHistory', '<EyraWriteIntentReview', '<EyraComposer', 'ref={conversationScrollRef}']) assert.ok(ui.includes(marker), marker);
  assert.ok(css.includes('grid-template-columns:var(--premium-dialog-rail) minmax(0,1fr)'));
});
test('conversation presentation retains separate evidence and message actions', () => {
  const timeline = read('components/eyra/EyraConversationTimeline.jsx');
  for (const marker of ['premium-message-eyra','premium-message-user','premium-source-panel','describeEyraCitedEvidence','onCopy(msg)','onSave(msg)']) assert.ok(timeline.includes(marker), marker);
});
