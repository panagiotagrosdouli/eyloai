import crypto from 'node:crypto';
import { AccessToken, RoomServiceClient, TrackSource } from 'livekit-server-sdk';
import { applyCors } from '../src/lib/api-cors.mjs';
import { readSupabaseApiConfig } from '../server/supabase-config.mjs';

const TOKEN_TTL_SECONDS = 600;
const MAX_PARTICIPANTS = 20;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function jsonHeaders(key) {
  const headers = { apikey: key, 'content-type': 'application/json', accept: 'application/json' };
  if (!key.startsWith('sb_')) headers.authorization = `Bearer ${key}`;
  return headers;
}

function readMediaConfig() {
  const url = String(process.env.LIVEKIT_URL || '').trim();
  const apiKey = String(process.env.LIVEKIT_API_KEY || '').trim();
  const apiSecret = String(process.env.LIVEKIT_API_SECRET || '').trim();
  let parsed;
  try { parsed = new URL(url); } catch { /* fail closed */ }
  if (!parsed || !['wss:', 'https:'].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash || !apiKey || !apiSecret) return null;
  return { clientUrl: `wss://${parsed.host}`, serverUrl: `https://${parsed.host}`, apiKey, apiSecret };
}

async function identify(request, config) {
  const bearer = request.headers?.authorization;
  if (typeof bearer !== 'string' || !/^Bearer \S+$/.test(bearer)) return null;
  const response = await fetch(`${config.url}/auth/v1/user`, { headers: { authorization: bearer, apikey: config.publicKey }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) return null;
  const user = await response.json();
  return typeof user?.id === 'string' && UUID.test(user.id)
    && typeof user.email === 'string' && user.email.trim() ? user : null;
}

async function db(config, path, options = {}) {
  const response = await fetch(`${config.url}/rest/v1/${path}`, {
    ...options,
    signal: AbortSignal.timeout(8000),
    headers: { ...jsonHeaders(config.serverKey), ...(options.headers || {}) },
  });
  if (!response.ok) throw Object.assign(new Error(`Meeting storage request failed (${response.status}).`), { status: response.status });
  return response.status === 204 ? null : response.json();
}

async function meetingFor(config, id) {
  const rows = await db(config, `meetings?id=eq.${encodeURIComponent(id)}&select=id,user_id,data,updated_date&limit=1`);
  if (!Array.isArray(rows) || rows.length > 1) throw new Error('Invalid meeting lookup.');
  if (!rows.length) return null;
  if (rows[0]?.id !== id || !UUID.test(rows[0]?.user_id || '')) throw new Error('Meeting identity could not be verified.');
  return rows[0];
}

function roomClient(media) {
  return new RoomServiceClient(media.serverUrl, media.apiKey, media.apiSecret);
}

function legacyRoomName(meetingId, ownerId, secret) {
  return `eylo-${crypto.createHmac('sha256', secret).update(`${meetingId}:${ownerId}`).digest('hex').slice(0, 36)}`;
}

function privateRoomName(meetingId, ownerId, sessionId, secret) {
  if (!UUID.test(sessionId || '')) throw new Error('Meeting session identity could not be verified.');
  return `eylo-${crypto.createHmac('sha256', secret).update(`${meetingId}:${ownerId}:${sessionId}`).digest('hex').slice(0, 36)}`;
}

async function persistMeetingSession(config, meeting, user, data) {
  if (typeof meeting.updated_date !== 'string' || !Number.isFinite(Date.parse(meeting.updated_date))) {
    throw Object.assign(new Error('Meeting changed before its room could be updated.'), { status: 409 });
  }
  const filters = new URLSearchParams({
    id: `eq.${meeting.id}`,
    user_id: `eq.${user.id}`,
    updated_date: `eq.${meeting.updated_date}`,
    select: 'id,user_id,data,updated_date',
  });
  const rows = await db(config, `meetings?${filters}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ data }),
  });
  if (!Array.isArray(rows) || rows.length !== 1 || rows[0]?.id !== meeting.id
    || rows[0]?.user_id !== user.id || rows[0]?.data?.livekit_session_id !== data.livekit_session_id) {
    throw Object.assign(new Error('Meeting changed before its room could be updated.'), { status: 409 });
  }
  return rows[0];
}

async function ensureRoom(service, name) {
  try {
    await service.createRoom({ name, emptyTimeout: 300, maxParticipants: MAX_PARTICIPANTS });
  } catch (error) {
    const rooms = await service.listRooms([name]).catch(() => []);
    if (!rooms.some(room => room.name === name)) throw error;
  }
}

async function issueToken(media, roomName, user, role, displayName) {
  const token = new AccessToken(media.apiKey, media.apiSecret, {
    identity: crypto.createHash('sha256').update(`eylo:${user.id}`).digest('hex').slice(0, 32),
    name: String(displayName || user.user_metadata?.full_name || user.email).slice(0, 80),
    ttl: TOKEN_TTL_SECONDS,
    metadata: JSON.stringify({ role }),
  });
  token.addGrant({
    roomJoin: true,
    room: roomName,
    roomAdmin: role === 'host',
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
    canPublishSources: [TrackSource.CAMERA, TrackSource.MICROPHONE, TrackSource.SCREEN_SHARE],
  });
  return token.toJwt();
}

function hashInvitation(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function send(response, status, body) {
  return response.status(status).json(body);
}

export default async function handler(request, response) {
  if (applyCors(request, response, ['POST'])) return;
  response.setHeader('Cache-Control', 'private, no-store');
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return send(response, 405, { error: 'Method not allowed.' });
  }

  const supabase = readSupabaseApiConfig();
  const media = readMediaConfig();
  if (!supabase.hasPublicConfig || !supabase.hasServerConfig) {
    return send(response, 503, { error: 'Meeting access needs verified Supabase server configuration.', code: 'MEETING_AUTH_NOT_CONFIGURED' });
  }
  if (!media) return send(response, 503, { error: 'Native video is awaiting a configured LiveKit media server.', code: 'LIVEKIT_NOT_CONFIGURED' });

  try {
    const user = await identify(request, supabase);
    if (!user) return send(response, 401, { error: 'Sign in with a verified EYLO account to access this meeting.' });
    const action = String(request.body?.action || '');
    const meetingId = String(request.body?.meetingId || '');
    if (!UUID.test(meetingId)) return send(response, 400, { error: 'A valid meeting is required.' });
    const meeting = await meetingFor(supabase, meetingId);
    if (!meeting) return send(response, 404, { error: 'Meeting not found.' });
    const host = meeting.user_id === user.id;

    if (action === 'invite') {
      if (!host) return send(response, 403, { error: 'Only the meeting host can invite participants.' });
      const email = String(request.body?.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || email === user.email.toLowerCase()) {
        return send(response, 400, { error: 'Enter a valid participant email address.' });
      }
      const currentParticipants = await db(supabase, `meeting_participants?meeting_id=eq.${encodeURIComponent(meetingId)}&status=in.(invited,accepted)&select=invited_email`);
      if (currentParticipants?.length >= MAX_PARTICIPANTS - 1 && !currentParticipants.some(participant => participant.invited_email === email)) {
        return send(response, 409, { error: 'This meeting has reached its participant limit.' });
      }
      const inviteToken = crypto.randomBytes(32).toString('base64url');
      const rows = await db(supabase, 'meeting_participants?on_conflict=meeting_id,invited_email', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({ meeting_id: meetingId, owner_user_id: meeting.user_id, invited_email: email, role: 'participant', status: 'invited', invite_token_hash: hashInvitation(inviteToken), invited_by: user.id, expires_at: new Date(Date.now() + 7 * 86400000).toISOString() }),
      });
      const origin = String(process.env.APP_URL || 'https://eyloai.vercel.app').replace(/\/$/, '');
      return send(response, 200, { inviteUrl: `${origin}/meetings?invite=${encodeURIComponent(inviteToken)}&meeting=${encodeURIComponent(meetingId)}`, expiresInSeconds: 604800, emailDelivery: 'not_configured', participantId: rows?.[0]?.id });
    }

    if (action === 'accept-invite') {
      const raw = String(request.body?.inviteToken || '');
      if (!/^[A-Za-z0-9_-]{40,60}$/.test(raw) || !user.email_confirmed_at) return send(response, 403, { error: 'A valid invitation and verified account are required.' });
      const rows = await db(supabase, `meeting_participants?meeting_id=eq.${encodeURIComponent(meetingId)}&invite_token_hash=eq.${hashInvitation(raw)}&status=eq.invited&select=id,invited_email,expires_at`);
      const invitation = rows?.[0];
      const expiry = Date.parse(invitation?.expires_at || '');
      if (!invitation || invitation.invited_email !== user.email.toLowerCase()
        || !Number.isFinite(expiry) || expiry <= Date.now()) {
        return send(response, 403, { error: 'This invitation is invalid, expired or addressed to another account.' });
      }
      // Consume the exact token with a compare-and-set update. A host may
      // revoke or reissue an invitation after the read above; filtering on its
      // hash, status and expiry prevents a stale request from accepting the
      // replacement invitation or racing another acceptance.
      const acceptedAt = new Date().toISOString();
      const acceptFilters = new URLSearchParams({
        id: `eq.${invitation.id}`,
        meeting_id: `eq.${meetingId}`,
        invited_email: `eq.${user.email.toLowerCase()}`,
        invite_token_hash: `eq.${hashInvitation(raw)}`,
        status: 'eq.invited',
        expires_at: `gt.${acceptedAt}`,
      });
      const accepted = await db(supabase, `meeting_participants?${acceptFilters}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ user_id: user.id, status: 'accepted', invite_token_hash: null, accepted_at: acceptedAt }),
      });
      if (accepted?.length !== 1 || accepted[0]?.id !== invitation.id
        || accepted[0]?.user_id !== user.id || accepted[0]?.status !== 'accepted') {
        return send(response, 409, { error: 'This invitation changed while it was being accepted. Request a current invitation and retry.' });
      }
      return send(response, 200, { accepted: true });
    }

    if (action === 'info') {
      if (!host) {
        const membership = await db(supabase, `meeting_participants?meeting_id=eq.${encodeURIComponent(meetingId)}&user_id=eq.${encodeURIComponent(user.id)}&status=eq.accepted&select=id&limit=1`);
        if (!membership?.length) return send(response, 403, { error: 'You are not an authorized participant in this meeting.' });
      }
      return send(response, 200, {
        id: meeting.id,
        title: String(meeting.data?.title || 'EYLO meeting').slice(0, 160),
        date: String(meeting.data?.date || ''),
        time: String(meeting.data?.time || ''),
        duration_minutes: Number(meeting.data?.duration_minutes) || 60,
        native_status: String(meeting.data?.native_status || ''),
        canStart: host,
      });
    }

    if (!['start', 'join', 'end'].includes(action)) return send(response, 400, { error: 'Choose start, join, invite, accept-invite, info or end.' });
    if (action === 'start' && !host) return send(response, 403, { error: 'Only the meeting host can start this room.' });
    if (action === 'end' && !host) return send(response, 403, { error: 'Only the meeting host can end this room.' });

    const data = meeting.data || {};
    // A session id separates each start from every earlier room. Existing
    // tokens are scoped to their room and therefore cannot re-enter a restart.
    if (action === 'start') {
      const service = roomClient(media);
      const previousRoom = UUID.test(data.livekit_session_id || '')
        ? privateRoomName(meeting.id, meeting.user_id, data.livekit_session_id, media.apiSecret)
        : legacyRoomName(meeting.id, meeting.user_id, media.apiSecret);
      const sessionId = crypto.randomUUID();
      const roomName = privateRoomName(meeting.id, meeting.user_id, sessionId, media.apiSecret);
      await ensureRoom(service, roomName);
      try {
        await persistMeetingSession(supabase, meeting, user, {
          ...data,
          native_video: true,
          native_status: 'live',
          livekit_session_id: sessionId,
          livekit_room_name: roomName,
          livekit_started_at: new Date().toISOString(),
        });
      } catch (error) {
        await service.deleteRoom(roomName).catch(() => {});
        throw error;
      }
      await service.deleteRoom(previousRoom).catch(() => {});
      return send(response, 200, { token: await issueToken(media, roomName, user, 'host', user.user_metadata?.full_name || user.email), serverUrl: media.clientUrl, roomName, role: 'host', expiresInSeconds: TOKEN_TTL_SECONDS });
    } else if (action === 'end') {
      if (data.native_status !== 'live') return send(response, 409, { error: 'This meeting is not live.' });
      const roomName = UUID.test(data.livekit_session_id || '')
        ? privateRoomName(meeting.id, meeting.user_id, data.livekit_session_id, media.apiSecret)
        : legacyRoomName(meeting.id, meeting.user_id, media.apiSecret);
      await roomClient(media).deleteRoom(roomName).catch(() => {});
      await persistMeetingSession(supabase, meeting, user, {
        ...data,
        native_status: 'ended',
        livekit_session_id: null,
        livekit_room_name: null,
        livekit_ended_at: new Date().toISOString(),
      });
      return send(response, 200, { ended: true });
    } else {
      if (!host) {
        const membership = await db(supabase, `meeting_participants?meeting_id=eq.${encodeURIComponent(meetingId)}&user_id=eq.${encodeURIComponent(user.id)}&status=eq.accepted&select=id&limit=1`);
        if (!membership?.length) return send(response, 403, { error: 'You are not an invited participant in this meeting.' });
      }
      if (data.native_status !== 'live') return send(response, 409, { error: 'The host has not started this meeting.' });
      if (!UUID.test(data.livekit_session_id || '')) return send(response, 409, { error: 'The host must restart this meeting before participants can join.' });
      const roomName = privateRoomName(meeting.id, meeting.user_id, data.livekit_session_id, media.apiSecret);
      const role = host ? 'host' : 'participant';
      const displayName = String(request.body?.displayName || user.user_metadata?.full_name || user.email).slice(0, 80);
      return send(response, 200, { token: await issueToken(media, roomName, user, role, displayName), serverUrl: media.clientUrl, roomName, role, expiresInSeconds: TOKEN_TTL_SECONDS });
    }
  } catch (error) {
    console.error('Native meeting request failed', { error_class: ['TimeoutError', 'AbortError', 'TypeError'].includes(error?.name) ? error.name : 'Error' });
    return send(response, error?.status === 404 ? 404 : error?.status === 409 ? 409 : 503, { error: error?.status === 409 ? error.message : 'The meeting service could not complete this request. Please retry.' });
  }
}
