import { jsPDF } from 'jspdf';
import { safeOfficialCallUrl } from './grant-proposal.mjs';
import { safeResearchSourceUrl } from './research-source-url.mjs';

const PAGE = { width: 595.28, height: 841.89, margin: 48, lineHeight: 14 };
const text = (value, limit = 8_000) => String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').trim().slice(0, limit);
const entries = (value, limit = 100) => Array.isArray(value) ? value.filter(item => item && typeof item === 'object').slice(0, limit) : [];

function base64(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  return btoa(binary);
}

/** @param {any} artifact @param {{ regularFont?: ArrayBuffer, boldFont?: ArrayBuffer }} [fonts] */
export async function createGrantProposalPdf(artifact = {}, fonts = {}) {
  const { regularFont, boldFont } = fonts;
  if (!(regularFont instanceof ArrayBuffer) || !(boldFont instanceof ArrayBuffer)) {
    throw new Error('Unicode fonts are required to preserve Greek and other non-Latin text in PDF exports.');
  }
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true, putOnlyUsedFonts: true });
  pdf.addFileToVFS('LiberationSans-Regular.ttf', base64(new Uint8Array(regularFont)));
  pdf.addFont('LiberationSans-Regular.ttf', 'LiberationSans', 'normal');
  pdf.addFileToVFS('LiberationSans-Bold.ttf', base64(new Uint8Array(boldFont)));
  pdf.addFont('LiberationSans-Bold.ttf', 'LiberationSans', 'bold');

  let y = PAGE.margin;
  let pages = 1;
  const ensureSpace = height => {
    if (y + height <= PAGE.height - PAGE.margin) return;
    pdf.addPage(); pages += 1; y = PAGE.margin;
  };
  const write = (value, { heading = false, indent = 0, muted = false, before = 0, after = 7, limit = 8_000 } = {}) => {
    const content = text(value, limit);
    if (!content) return;
    if (before) { ensureSpace(before); y += before; }
    pdf.setFont('LiberationSans', heading ? 'bold' : 'normal');
    pdf.setFontSize(heading ? 12 : 9.5);
    pdf.setTextColor(muted ? 90 : heading ? 24 : 42, muted ? 90 : heading ? 68 : 52, muted ? 90 : heading ? 105 : 65);
    const lines = pdf.splitTextToSize(content, PAGE.width - PAGE.margin * 2 - indent);
    const lineHeight = heading ? 17 : PAGE.lineHeight;
    for (const line of lines) {
      ensureSpace(lineHeight);
      pdf.text(line, PAGE.margin + indent, y, { baseline: 'top' });
      y += lineHeight;
    }
    y += after;
  };

  const call = artifact.call_source || {};
  const sourceUrl = safeOfficialCallUrl(call.url || call.source_url);
  write('Grant proposal draft', { heading: true, limit: 180, after: 2 });
  write('Researcher review required · Not submitted · Not an award or institutional approval', { muted: true, limit: 400, after: 14 });
  write(`Official call: ${call.title || 'Not specified'}`, { heading: true, limit: 400 });
  write(`Official source URL: ${sourceUrl || 'Not supplied or not a validated public URL'}`, { limit: 1_000 });
  write(`Project idea: ${artifact.project_idea || 'Not specified'}`, { limit: 1_500 });
  write(`Discipline: ${artifact.discipline_label || artifact.discipline || 'Not specified'} · Language: ${artifact.language_label || artifact.language || 'English'}`, { limit: 500, after: 12 });

  const requirements = entries(artifact.call_requirements);
  write('Call requirements and provenance', { heading: true, before: 6 });
  if (requirements.length) {
    for (const item of requirements) {
      const origin = [item.source_document_name || item.source_title || 'researcher-supplied call text', item.page ? `p. ${item.page}` : item.section || (item.line ? `line ${item.line}` : '')].filter(Boolean).join(' · ');
      write(`[${text(item.id, 80)}] ${text(item.confirmation_status || 'unconfirmed').toUpperCase()} · ${origin}: ${item.quote || item.text || 'Requirement text unavailable.'}`, { indent: 8, limit: 2_000, after: 5 });
    }
  } else write('No extracted requirements. Enter and confirm call requirements before submission.', { muted: true, indent: 8, limit: 300 });

  const sections = entries(Array.isArray(artifact.edited_sections) ? artifact.edited_sections : artifact.draft?.sections);
  const requirementsById = new Map(requirements.map(item => [String(item.id), item]));
  const bibliography = entries(artifact.bibliography, 200);
  const bibliographyById = new Map(bibliography.map(item => [String(item.id), item]));
  write('Proposal narrative', { heading: true, before: 10 });
  if (sections.length) {
    for (const section of sections) {
      write(section.heading || 'Untitled section', { heading: true, before: 6, limit: 500 });
      write(section.content || section.text || '', { indent: 8, limit: 12_000, after: 5 });
      const linkedRequirements = [...new Set(Array.isArray(section.requirement_ids) ? section.requirement_ids.map(String) : [])]
        .map(id => requirementsById.get(id)).filter(Boolean).map(item => `[${item.id}]`);
      if (linkedRequirements.length) write(`Mapped call requirements: ${linkedRequirements.join(', ')}`, { muted: true, indent: 8, limit: 1_000, after: 4 });
      const sourceIds = [...new Set(Array.isArray(section.source_ids) ? section.source_ids.map(String) : [])]
        .map(id => bibliographyById.get(id)).filter(Boolean).slice(0, 30)
        .map(item => `${text(item.authors, 250)} (${text(item.year, 16)})`);
      if (sourceIds.length) write(`Linked scholarly records: ${sourceIds.join('; ')}`, { muted: true, indent: 8, limit: 2_000, after: 6 });
    }
  } else write('No narrative sections have been generated.', { muted: true, indent: 8, limit: 300 });

  write('Bibliography', { heading: true, before: 10 });
  if (bibliography.length) {
    for (const item of bibliography) {
      const doi = text(item.doi, 200);
      const link = safeResearchSourceUrl(item);
      write(`${item.authors || 'Authors unavailable'}${item.year ? ` (${text(item.year, 16)})` : ''}. ${item.title || 'Title unavailable'}.${doi ? ` DOI: ${doi}.` : ''}${link ? ` ${link}` : ''}`, { indent: 8, limit: 2_500, after: 5 });
    }
  } else write('No bibliography records are linked to this draft.', { muted: true, indent: 8, limit: 250 });

  const workPackages = entries(artifact.edited_work_packages || artifact.draft?.work_packages, 50);
  write('Provisional work packages and planning', { heading: true, before: 10 });
  if (workPackages.length) {
    for (const item of workPackages) {
      write(`${text(item.code, 80)} · ${text(item.title, 300)}`, { heading: true, indent: 8, limit: 500, after: 3 });
      write(`Objective: ${item.objective || 'Researcher input required'}`, { indent: 16, limit: 1_500, after: 3 });
      for (const [label, values] of [['Activities', item.activities], ['Deliverables', item.deliverables], ['Milestones', item.milestones]]) {
        if (Array.isArray(values) && values.length) write(`${label}: ${values.slice(0, 30).map(value => text(value, 300)).join('; ')}`, { indent: 16, limit: 2_000, after: 3 });
      }
      write(`Partner: ${item.partner_name || 'Researcher input required; no commitment recorded.'}`, { muted: true, indent: 16, limit: 400, after: 5 });
    }
  } else write('No provisional work packages are available.', { muted: true, indent: 8, limit: 250 });

  const timeline = entries(artifact.draft?.timeline, 100);
  if (timeline.length) {
    write('Provisional relative timeline', { heading: true, before: 8 });
    for (const item of timeline) write(`${item.sequence || 'Sequence requires review'} · ${item.work_package_code || 'Work package mapping required'} · ${item.milestone || 'Milestone requires review'} · Dependency: ${item.dependency || 'None supplied'} · Provisional`, { indent: 8, limit: 1_500, after: 4 });
  }

  const risks = entries(artifact.draft?.risks, 100);
  write('Provisional risk register', { heading: true, before: 10 });
  if (risks.length) {
    for (const item of risks) write(`${item.risk || 'Risk requires researcher input'} · Likelihood: ${item.likelihood || 'not assessed'} · Impact: ${item.impact || 'not assessed'} · Mitigation: ${item.mitigation || 'not specified'} · Owner: ${item.owner || 'Researcher input required'}`, { indent: 8, limit: 2_000, after: 5 });
  } else write('No risk entries are available.', { muted: true, indent: 8, limit: 250 });

  const budgetLines = entries(artifact.draft?.budget_lines, 100);
  write('Provisional budget structure', { heading: true, before: 10 });
  write('Only researcher-supplied figures are included. An empty amount means no figure was supplied; confirm currency, eligibility and funder rules.', { muted: true, limit: 500, after: 5 });
  if (budgetLines.length) {
    for (const item of budgetLines) write(`${item.category || 'Category requires review'} · Supplied amount: ${item.amount_text || 'Not supplied'} · Basis: ${item.basis || 'Researcher input required'} · Figure ID: ${item.figure_id || '—'}`, { indent: 8, limit: 1_800, after: 5 });
  } else write('No provisional budget lines are available.', { muted: true, indent: 8, limit: 250 });

  write('Human review and limitations', { heading: true, before: 10 });
  write('Verify every requirement against the official call and each scholarly claim against the original publication. Confirm eligibility, deadlines, budget rules, partner roles, institutional facts, ethics, feasibility, reproducibility and submission terms with authorized researchers and officials. This draft does not constitute funder acceptance, institutional approval or submission.', { limit: 1_600, after: 12 });

  for (let index = 1; index <= pages; index += 1) {
    pdf.setPage(index);
    pdf.setFont('LiberationSans', 'normal'); pdf.setFontSize(8); pdf.setTextColor(100);
    pdf.text(`DRAFT · Requires researcher review · ${index}/${pages}`, PAGE.width / 2, PAGE.height - 28, { align: 'center' });
  }
  pdf.setProperties({ title: `Grant proposal draft — ${text(call.title || artifact.project_idea || 'Research call', 180)}`, subject: 'Researcher-reviewed grant proposal draft with call provenance', author: 'EYLO Proposal Studio', keywords: 'grant proposal, researcher review, draft' });
  return pdf.output('blob');
}
