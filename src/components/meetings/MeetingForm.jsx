import React, { useState } from 'react';
import { X } from 'lucide-react';
import { normalizeMeetingLink } from '@/lib/meeting-links.mjs';

const CALL_TYPES = [
  { value: 'project_meeting', label: 'Project Meeting' },
  { value: 'research_discussion', label: 'Research Discussion' },
  { value: 'phd_supervision', label: 'Potential PhD Supervision Discussion' },
  { value: 'collaboration_call', label: 'Collaboration Call' },
  { value: 'mentor_call', label: 'Mentor Call' },
  { value: 'funding_preparation', label: 'Funding Preparation' },
  { value: 'startup_planning', label: 'Startup Planning' },
  { value: 'team_sync', label: 'Team Sync' },
];

/**
 * @param {{
 *   projects?: any[],
 *   onSave: (form: any) => Promise<void>|void,
 *   onCancel: () => void,
 *   initial?: any
 * }} props
 */
export default function MeetingForm({ projects = [], onSave, onCancel, initial = {} }) {
  const [form, setForm] = useState({
    title: '',
    call_type: 'project_meeting',
    project_id: '',
    project_title: '',
    date: '',
    time: '',
    duration_minutes: 60,
    participants: '',
    agenda: '',
    meeting_link: '',
    notes: '',
    status: 'scheduled',
    invitation_status: 'not_sent',
    confirmation_reference: '',
    native_video: true,
    ...initial,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const set = (key, val) => setForm(f => ({ ...f, [key]: val }));

  const handleProjectChange = (id) => {
    const proj = projects.find(p => p.id === id);
    set('project_id', id);
    set('project_title', proj?.title || '');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (form.call_type === 'phd_supervision' && form.invitation_status === 'accepted' && !String(form.confirmation_reference || '').trim()) {
        throw new Error('Record how the recipient confirmed the meeting before marking it accepted.');
      }
      await onSave({
        ...form,
        title: form.title.trim(),
        meeting_link: normalizeMeetingLink(form.meeting_link),
        duration_minutes: Math.min(1440, Math.max(1, Number(form.duration_minutes) || 60)),
      });
    } catch (saveError) {
      setError(saveError?.message || 'The meeting could not be saved. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-card border border-border rounded-2xl p-6 space-y-4">
      <div className="flex items-center justify-between mb-2">
        <h2 className="font-heading font-bold text-base">{initial.id ? 'Edit Meeting Plan' : 'Plan a Meeting'}</h2>
        <button type="button" aria-label="Close" onClick={onCancel} className="p-1.5 rounded-lg hover:bg-secondary transition-colors">
          <X size={15} className="text-muted-foreground" />
        </button>
      </div>

      <p className="-mt-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs leading-5 text-muted-foreground">Saving creates a personal plan in your EYLO workspace. It does not send invitations or confirm participant availability.</p>

      {error && <div role="alert" className="rounded-lg border border-red-500/20 bg-red-500/5 px-3 py-2 text-xs text-red-700 dark:text-red-200">{error}</div>}

      {/* Title */}
      <div>
        <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">Title *</label>
        <input required value={form.title} onChange={e => set('title', e.target.value)}
          placeholder="e.g. Weekly Research Sync"
          className="w-full px-3 py-2 rounded-lg border border-border bg-secondary text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40" />
      </div>

      {/* Type & Project */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">Call Type</label>
          <select aria-label="Call Type" value={form.call_type} onChange={e => set('call_type', e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-border bg-secondary text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40">
            {CALL_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div>
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">Linked Project</label>
          <select aria-label="Project" value={form.project_id} onChange={e => handleProjectChange(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-border bg-secondary text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40">
            <option value="">— None —</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </div>
      </div>

      {/* Date, Time, Duration */}
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">Date *</label>
          <input aria-label="Date" required type="date" value={form.date} onChange={e => set('date', e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-border bg-secondary text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40" />
        </div>
        <div>
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">Time</label>
          <input aria-label="Time" type="time" value={form.time} onChange={e => set('time', e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-border bg-secondary text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40" />
        </div>
        <div>
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">Duration (min)</label>
          <input aria-label="Duration (minutes)" type="number" min="1" max="1440" value={form.duration_minutes} onChange={e => set('duration_minutes', e.target.value === '' ? '' : Number(e.target.value))}
            className="w-full px-3 py-2 rounded-lg border border-border bg-secondary text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40" />
        </div>
      </div>

      <div>
        <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">Personal plan status</label>
        <select aria-label="Status" value={form.status || 'scheduled'} onChange={e => set('status', e.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-border bg-secondary text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40">
          <option value="scheduled">Planned</option>
          <option value="in_progress">In progress</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {form.call_type === 'phd_supervision' && (
        <div className="rounded-xl border border-border p-3">
          <label className="mb-1 block text-xs font-semibold">Supervisor invitation status (manually tracked)</label>
          <select aria-label="Invitation status" value={form.invitation_status || 'not_sent'} onChange={e => set('invitation_status', e.target.value)}
            className="w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm">
            <option value="not_sent">Draft only — not sent</option>
            <option value="awaiting_reply">I sent the request — awaiting reply</option>
            <option value="accepted">Recipient explicitly accepted</option>
            <option value="declined">Recipient declined</option>
          </select>
          {form.invitation_status === 'accepted' && (
            <div className="mt-3">
              <label className="mb-1 block text-xs font-medium">Confirmation reference *</label>
              <textarea required value={form.confirmation_reference || ''} onChange={e => set('confirmation_reference', e.target.value.slice(0, 1000))}
                rows={2} placeholder="e.g. Professor confirmed by email on 2026-10-17. Do not paste private email contents."
                className="w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm" />
            </div>
          )}
          <p className="mt-2 text-xs text-muted-foreground">Only mark accepted after receiving a direct confirmation. EYLO cannot verify replies automatically.</p>
        </div>
      )}

      {/* Participants */}
      <div>
        <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">Participants (comma-separated emails/names)</label>
        <input value={form.participants} onChange={e => set('participants', e.target.value)}
          placeholder="alice@lab.com, Bob Smith, Dr. Chen..."
          className="w-full px-3 py-2 rounded-lg border border-border bg-secondary text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40" />
      </div>

      {/* The person's own call link */}
      <div>
        <label htmlFor="meeting-call-link" className="mb-1 block text-sm font-semibold text-foreground">Video call link (optional)</label>
        <p id="meeting-call-link-help" className="mb-2 text-sm text-muted-foreground">Paste a link from Google Meet, Zoom or Teams. You can then open the call from this meeting.</p>
        <input id="meeting-call-link" aria-describedby="meeting-call-link-help" type="url" value={form.meeting_link} onChange={e => set('meeting_link', e.target.value)}
          placeholder="https://meet.google.com/…"
          className="w-full px-3 py-2 rounded-lg border border-border bg-secondary text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40" />
      </div>

      {/* Agenda */}
      <div>
        <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">Agenda</label>
        <textarea value={form.agenda} onChange={e => set('agenda', e.target.value)}
          rows={3} placeholder="Key topics, goals, discussion points..."
          className="w-full px-3 py-2 rounded-lg border border-border bg-secondary text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 resize-none" />
      </div>

      <div className="flex gap-3 pt-2">
        <button type="submit" disabled={saving}
          className="flex-1 py-2.5 rounded-xl eyra-gradient text-white text-sm font-semibold disabled:opacity-50 hover:opacity-90 transition-opacity">
          {saving ? 'Saving...' : initial.id ? 'Update Meeting Plan' : 'Save Meeting Plan'}
        </button>
        <button type="button" onClick={onCancel}
          className="px-4 py-2.5 rounded-xl border border-border text-sm text-muted-foreground hover:bg-secondary transition-colors">
          Cancel
        </button>
      </div>
    </form>
  );
}
