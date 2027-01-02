import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { base44 } from '@/api/base44Client';
import { useToast } from '@/components/ui/use-toast';
import MeetingCard from '@/components/meetings/MeetingCard';
import MeetingForm from '@/components/meetings/MeetingForm';
import MeetingDetail from '@/components/meetings/MeetingDetail';
import { Plus, Calendar, Clock, Loader2, Search, Video } from 'lucide-react';
import moment from 'moment';
import { useSearchParams } from 'react-router-dom';
import { upcomingMeetingPlans, parseMeetingDate } from '@/lib/meeting-plans.mjs';
import { apiUrl } from '@/lib/api-url';
import { getUsableSession } from '@/lib/supabaseClient';

const TABS = ['Upcoming', 'Past', 'All'];

export default function Meetings() {
  const { user } = useAuth();
  return user?.id ? <PrivateMeetings key={user.id} ownerId={user.id} /> : <main className="eylo-page">Sign in to view meetings.</main>;
}

function PrivateMeetings({ ownerId }) {
  const alive = useRef(true);
  const operationRef = useRef(false);
  const loadEpoch = useRef(0);
  const [meetings, setMeetings] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [startingCall, setStartingCall] = useState(false);
  const [instantCall, setInstantCall] = useState(false);
  const [invitedCall, setInvitedCall] = useState(false);
  const [invitedMeeting, setInvitedMeeting] = useState(null);
  const [inviteError, setInviteError] = useState('');
  const [inviteLoading, setInviteLoading] = useState(false);
  const [selected, setSelected] = useState(null);
  const [tab, setTab] = useState('Upcoming');
  const [searchTerm, setSearchTerm] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();

  useEffect(() => { alive.current = true; void loadData(); return () => { alive.current = false; loadEpoch.current += 1; }; }, []);
  useEffect(() => { setSearchTerm(searchParams.get('q') || ''); }, [searchParams]);
  const personToDiscuss = searchParams.get('person')?.trim().slice(0, 160) || '';
  const phdDiscussion = searchParams.get('type') === 'phd_supervision';
  const discussionTopic = searchParams.get('topic')?.trim().slice(0, 180) || '';
  const inviteToken = searchParams.get('invite') || '';
  const inviteMeetingId = searchParams.get('meeting') || '';
  useEffect(() => { if (personToDiscuss) setShowForm(true); }, [personToDiscuss]);

  useEffect(() => {
    if (!inviteToken || !inviteMeetingId) return undefined;
    let active = true;
    (async () => {
      setInviteLoading(true); setInviteError('');
      try {
        const session = await getUsableSession({ required: true, validate: true });
        if (!active || session.user.id !== ownerId) throw new Error('Your account changed.');
        const response = await fetch(apiUrl('/api/meeting-room'), {
          method: 'POST', signal: AbortSignal.timeout(15000), headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ action: 'accept-invite', meetingId: inviteMeetingId, inviteToken }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Invitation could not be accepted.');
        if (active) setSearchParams({ meeting: inviteMeetingId }, { replace: true });
      } catch (error) { if (active) setInviteError(error instanceof Error ? error.message : 'Invitation could not be accepted.'); }
      finally { if (active) setInviteLoading(false); }
    })();
    return () => { active = false; };
  }, [inviteToken, inviteMeetingId, setSearchParams]);

  useEffect(() => {
    if (!inviteMeetingId || inviteToken) return undefined;
    let active = true;
    let pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      try {
        const session = await getUsableSession({ required: true, validate: true });
        if (!active || session.user.id !== ownerId) throw new Error('Your account changed.');
        const response = await fetch(apiUrl('/api/meeting-room'), {
          method: 'POST', signal: AbortSignal.timeout(15000), headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ action: 'info', meetingId: inviteMeetingId }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'This meeting is not available to your account.');
        if (active) { setInvitedMeeting(result); setInviteError(''); }
      } catch (error) { if (active) setInviteError(error instanceof Error ? error.message : 'Meeting could not be loaded.'); }
      finally { pending = false; if (active) setInviteLoading(false); }
    };
    setInviteLoading(true); refresh();
    const interval = window.setInterval(refresh, 8000);
    return () => { active = false; window.clearInterval(interval); };
  }, [inviteMeetingId, inviteToken]);

  const loadData = async () => {
    const epoch = ++loadEpoch.current;
    setLoading(true);
    setLoadError('');
    const [m, p] = await Promise.allSettled([
      base44.entities.Meeting.list('-date', 100, ownerId),
      base44.entities.Project.list('-updated_date', 50, ownerId),
    ]);
    if (!alive.current || epoch !== loadEpoch.current) return;
    // Transient provider failures must not erase records already loaded in this session.
    if (m.status === 'fulfilled') setMeetings(m.value);
    if (p.status === 'fulfilled') setProjects(p.value);
    if (m.status === 'rejected' || p.status === 'rejected') {
      setLoadError('Some meeting data could not be loaded. Retry to refresh your workspace.');
    }
    setLoading(false);
  };

  const handleSave = async (data) => {
    if (operationRef.current || !alive.current) throw new Error('A meeting action is already in progress.');
    operationRef.current = true;
    try {
      if (data.id) {
        await base44.entities.Meeting.update(data.id, data, ownerId);
        if (!alive.current) return;
        toast({ title: 'Meeting plan updated' });
      } else {
        await base44.entities.Meeting.create(data, ownerId);
        if (!alive.current) return;
        toast({ title: 'Meeting plan saved', description: 'No invitation was sent. Share the details with participants yourself.' });
      }
      setShowForm(false);
      if (personToDiscuss) setSearchParams({}, { replace: true });
      setSelected(null);
      await loadData();
    } catch (error) {
      if (alive.current) toast({ title: 'Meeting could not be saved', description: error?.message || 'Please try again.', variant: 'destructive' });
      throw error;
    } finally { operationRef.current = false; }
  };

  const startInstantCall = async () => {
    if (operationRef.current || !alive.current) return;
    operationRef.current = true;
    setStartingCall(true);
    try {
      const now = new Date();
      const plan = {
        title: 'Instant EYLO meeting',
        call_type: 'research_discussion',
        date: moment(now).format('YYYY-MM-DD'),
        time: now.toTimeString().slice(0, 5),
        duration_minutes: 60,
        status: 'in_progress',
        native_video: true,
        participants: '',
        agenda: '',
        notes: '',
      };
      const saved = await base44.entities.Meeting.create(plan, ownerId);
      if (!saved?.id) throw new Error('The meeting could not be confirmed as saved.');
      if (!alive.current) return;
      setInstantCall(true);
      setSelected(saved);
    } catch (error) {
      if (alive.current) toast({
        title: 'Video meeting could not be started',
        description: error instanceof Error ? error.message : 'Please retry.',
        variant: 'destructive',
      });
    } finally {
      operationRef.current = false;
      if (alive.current) setStartingCall(false);
    }
  };

  const handleDelete = async (id) => {
    if (operationRef.current || !alive.current) return;
    operationRef.current = true;
    try {
      await base44.entities.Meeting.delete(id, ownerId);
      if (!alive.current) return;
      toast({ title: 'Meeting deleted' });
      setSelected(null);
      await loadData();
    } catch (error) {
      if (alive.current) toast({ title: 'Meeting could not be deleted', description: error?.message || 'Please try again.', variant: 'destructive' });
    } finally { operationRef.current = false; }
  };

  const today = moment().startOf('day');
  const filtered = meetings.filter(m => {
    const d = parseMeetingDate(m.date);
    if (!d) return false;
    const matchesTab = tab === 'Upcoming' ? d.isSameOrAfter(today) : tab === 'Past' ? d.isBefore(today) : true;
    const q = searchTerm.trim().toLowerCase();
    const matchesQuery = !q || [m.title, m.participants, m.project_title, m.agenda, m.notes]
      .some(value => String(value || '').toLowerCase().includes(q));
    return matchesTab && matchesQuery;
  });

  const upcoming = upcomingMeetingPlans(meetings, today);

  if (selected) {
    return (
      <MeetingDetail
        meeting={selected}
        autoJoin={instantCall || invitedCall}
        autoAction={invitedCall ? 'join' : 'start'}
        projects={projects}
        onBack={() => { setSelected(null); setInstantCall(false); setInvitedCall(false); }}
        onSave={handleSave}
        onDelete={handleDelete}
        onUpdate={loadData}
      />
    );
  }

  if (inviteToken || inviteMeetingId) {
    return (
      <div className="eylo-page mx-auto max-w-2xl">
        <div className="rounded-2xl border border-border bg-card p-6">
          <h1 className="eylo-page-heading">EYLO meeting invitation</h1>
          {inviteLoading && <p className="mt-3 text-sm text-muted-foreground">Verifying your invitation…</p>}
          {inviteError && <div role="alert" className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">{inviteError}</div>}
          {invitedMeeting && <>
            <h2 className="mt-5 text-lg font-semibold">{invitedMeeting.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{invitedMeeting.native_status === 'live' ? 'The host has started the secure EYLO room.' : 'Your invitation is accepted. Waiting for the host to start the room.'}</p>
            {invitedMeeting.native_status === 'live' && <button type="button" onClick={() => { setInvitedCall(true); setSelected(invitedMeeting); }} className="mt-5 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground"><Video size={15} className="mr-2 inline"/>Join meeting</button>}
          </>}
        </div>
      </div>
    );
  }

  if (showForm) {
    return (
      <div className="eylo-page max-w-3xl">
        <MeetingForm
          projects={projects}
          initial={personToDiscuss ? {
            title: phdDiscussion ? `Potential PhD supervision discussion with ${personToDiscuss}` : `Research discussion with ${personToDiscuss}`,
            call_type: phdDiscussion ? 'phd_supervision' : 'research_discussion',
            participants: personToDiscuss,
            agenda: phdDiscussion
              ? `Discuss potential doctoral research alignment${discussionTopic ? ` in ${discussionTopic}` : ''}. Verify the researcher's academic role, eligibility to supervise, availability and official application procedure. This is a personal meeting plan; no invitation or booking has been sent.`
              : '',
          } : {}}
          onSave={handleSave}
          onCancel={() => { setShowForm(false); if (personToDiscuss) setSearchParams({}, { replace: true }); }}
        />
      </div>
    );
  }

  return (
    <div className="eylo-page">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="eylo-page-heading">Meetings</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Plan, call, keep the notes. Invitations are not sent automatically.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={startInstantCall} disabled={startingCall}
            className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
            <Video size={15} /> {startingCall ? 'Opening room…' : 'Start video meeting'}
          </button>
          <button type="button" onClick={() => setShowForm(true)}
            className="flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold hover:bg-secondary">
            <Plus size={15} /> Schedule meeting
          </button>
        </div>
      </header>

      <div className="relative mb-5 max-w-md">
        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input type="search" value={searchTerm} onChange={event => setSearchTerm(event.target.value)} placeholder="Search meetings..." aria-label="Search meetings" className="w-full h-10 pl-10 pr-4 rounded-xl border border-border bg-secondary text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40" />
      </div>

      {/* Upcoming strip */}
      {loadError && <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-foreground"><span>{loadError}</span><button type="button" onClick={loadData} className="font-semibold text-primary underline">Retry loading</button></div>}
      {upcoming.length > 0 && (
        <div className="mb-6 p-4 rounded-2xl border border-primary/20 bg-primary/5">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-primary mb-3 flex items-center gap-1.5">
            <Clock size={11} /> Next Up
          </p>
          <div className="grid sm:grid-cols-3 gap-3">
            {upcoming.map(m => (
              <button key={m.id} onClick={() => setSelected(m)} className="text-left p-3 rounded-xl border border-border bg-card hover:border-primary/40 transition-colors">
                <p className="text-xs font-semibold truncate">{m.title}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">{moment(m.date).format('MMM D')} {m.time && `· ${m.time}`}</p>
                {m.project_title && <p className="text-[10px] text-primary mt-0.5 truncate">{m.project_title}</p>}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 mb-4 border-b border-border/60">
        {TABS.map(t => (
          <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${tab === t ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
            {t}
          </button>
        ))}
      </div>

      {/* List */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground text-sm">
          <Loader2 size={16} className="animate-spin text-primary" /> Loading meetings...
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16">
          <div className="w-14 h-14 rounded-2xl bg-secondary flex items-center justify-center mx-auto mb-3">
            <Calendar size={22} className="text-muted-foreground" />
          </div>
          <p className="text-sm font-medium mb-1">No {tab.toLowerCase()} meetings</p>
          <p className="text-xs text-muted-foreground mb-4">Create a meeting plan to get started</p>
          <button onClick={() => setShowForm(true)} className="text-xs text-primary font-medium hover:underline">+ New Meeting Plan</button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(m => (
            <MeetingCard key={m.id} meeting={m} onClick={() => setSelected(m)} />
          ))}
        </div>
      )}
    </div>
  );
}
