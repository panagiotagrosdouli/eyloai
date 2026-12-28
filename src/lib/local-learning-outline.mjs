const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g;

function clean(value, limit) {
  return String(value || '').replace(CONTROL_CHARACTERS, '').trim().slice(0, limit);
}

function splitIntoSections(source, count) {
  return Array.from({ length: count }, (_, index) => {
    const start = Math.floor(index * source.length / count);
    const end = Math.floor((index + 1) * source.length / count);
    return source.slice(start, end).trim();
  });
}

function sectionTitle(text, index) {
  const words = text.replace(/\s+/g, ' ').split(' ').filter(Boolean);
  const preview = words.slice(0, 6).join(' ');
  return `Part ${index + 1}${preview ? `: ${preview}${words.length > 6 ? '…' : ''}` : ''}`;
}

/** Create an editable study outline without calling a model or external service. */
export function buildLocalLearningOutline({ source = '', subject = '', lessonCount = 5, sourceTitle = 'User-provided course material' } = {}) {
  const material = clean(source, 8000);
  const count = Number(lessonCount);
  if (material.length < 30) throw new Error('Choose at least 30 characters of course material.');
  if (!Number.isInteger(count) || count < 1 || count > 8) throw new Error('Choose between 1 and 8 lessons.');
  if (material.length < count) throw new Error('Add more course material or choose fewer lessons.');
  const sections = splitIntoSections(material, count);
  const label = clean(subject, 160) || clean(sourceTitle, 160) || 'General learning';
  return {
    description: `Local study outline for ${label}. The sections preserve the supplied material and require your review; no AI or external source was used.`,
    lessons: sections.map((section, index) => ({
      title: sectionTitle(section, index),
      objective: `Identify and review the main ideas in part ${index + 1} of the supplied material.`,
      content: `Source excerpt from ${sourceTitle}:\n\n${section}\n\nStudy note: verify this excerpt against the original material and add your own explanation before treating it as mastered.`,
    })),
  };
}
