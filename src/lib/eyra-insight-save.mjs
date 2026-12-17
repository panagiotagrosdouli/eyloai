/** Persist an explicitly selected EYRA insight under its initiating account. */
export async function saveOwnedEyraInsight(repository, message, mode, ownerId) {
  if (typeof ownerId !== 'string' || !ownerId.trim() || typeof message?.content !== 'string' || !message.content.trim()) {
    throw new Error('An owned insight is required.');
  }
  const plainText = message.content.replace(/[#*\x60]/g, '').replace(/\s+/g, ' ').trim();
  const payload = {
    title: 'EYRA · ' + (plainText.slice(0, 72) || 'Saved insight'),
    description: message.content,
    status: 'saved',
    source: 'eyra',
    category: message.mode || mode,
  };
  const saved = await repository.create(payload, ownerId);
  if (!saved || typeof saved.id !== 'string' || !saved.id.trim() || saved.user_id !== ownerId
    || Object.entries(payload).some(([field, value]) => saved[field] !== value)) {
    throw new Error('Insight save could not be confirmed. Check Idea Vault before retrying.');
  }
  return saved;
}
