/**
 * Mirage Cloister — Zero-dependency Supabase Cloud Client
 *
 * Uses modern Supabase Publishable Key (sent strictly via `apikey` header)
 * and standard Supabase Auth JWTs (sent via `Authorization: Bearer <jwt>`).
 * Supports guest-first play with automatic local-to-cloud progress merging,
 * personal profiles, and global per-chapter / full-12-chapter leaderboards.
 */

export const SUPABASE_URL = 'https://shcdixestrufomiqydwr.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_vMkDY94MC1u9A5LzjL2JJQ_EMAHkQg1';

const SESSION_STORAGE_KEY = 'mirage_cloister_supabase_session_v1';
const REQUEST_TIMEOUT_MS = 10000;

export const AVATARS = [
  { id: 'spire', glyph: '▲', label: 'Spire' },
  { id: 'prism', glyph: '◈', label: 'Prism' },
  { id: 'arch', glyph: '⬡', label: 'Dome' },
  { id: 'compass', glyph: '✦', label: 'Compass' },
  { id: 'moon', glyph: '☾', label: 'Moon' },
  { id: 'crown', glyph: '♛', label: 'Crown' },
];

export function getAvatarMeta(avatarId) {
  return AVATARS.find((a) => a.id === avatarId) || AVATARS[0];
}

export function validateUsername(raw) {
  const name = typeof raw === 'string' ? raw.trim() : '';
  if (name.length < 2 || name.length > 20) {
    return { ok: false, error: 'Username must be between 2 and 20 characters' };
  }
  if (/[\r\n\t\x00-\x1f]/.test(name)) {
    return { ok: false, error: 'Username cannot contain control characters' };
  }
  return { ok: true, username: name, usernameLower: name.toLowerCase() };
}

export function validatePassword(raw) {
  const pw = typeof raw === 'string' ? raw : '';
  if (pw.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters' };
  }
  if (pw.length > 72) {
    return { ok: false, error: 'Password cannot exceed 72 characters' };
  }
  return { ok: true, password: pw };
}

/** Pure-JS SHA-256 fallback for environments without crypto.subtle (e.g. non-localhost HTTP) */
function sha256FallbackHex(input) {
  const bytes = new TextEncoder().encode(input);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

export async function deriveAuthEmail(username) {
  const lower = String(username || '').trim().toLowerCase();
  const seed = `mirage-cloister:v1:${lower}`;
  let hex = '';
  if (globalThis.crypto?.subtle?.digest) {
    try {
      const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(seed));
      hex = Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch (_) {
      hex = sha256FallbackHex(seed);
    }
  } else {
    hex = sha256FallbackHex(seed);
  }
  return `u_${hex.slice(0, 24)}@players.miragecloister.app`;
}

function mapSupabaseError(status, payload, fallback = 'Network request failed. Please try again.') {
  const raw =
    (payload && (payload.msg || payload.error_description || payload.message || payload.error)) || '';
  const text = String(raw);
  const lower = text.toLowerCase();

  if (lower.includes('invalid login credentials') || lower.includes('invalid_credentials')) {
    return 'Incorrect username or password';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'This username is already taken. Try signing in or pick another.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Account pending confirmation: disable Confirm email in Supabase Dashboard and retry.';
  }
  if (lower.includes('rate limit') || status === 429) {
    return 'Too many requests. Please wait a moment and try again.';
  }
  if (lower.includes('password should be at least')) {
    return 'Password must be at least 6 characters';
  }
  if (lower.includes('duplicate key') || lower.includes('username_lower')) {
    return 'This username is already in use. Please choose another.';
  }
  return text || fallback;
}

export class MirageCloudClient {
  constructor() {
    this.session = null;
    this.profile = null;
    this.records = [];
    this.lastError = null;
  }

  isSignedIn() {
    return Boolean(this.session?.access_token && this.session?.user?.id);
  }

  getUserId() {
    return this.session?.user?.id || null;
  }

  async _readStoredSession() {
    const sdkStorage = globalThis.OpenDesignGameSDK?.storage;
    if (sdkStorage?.getJson) {
      try {
        const stored = await sdkStorage.getJson(SESSION_STORAGE_KEY, null);
        if (stored && typeof stored === 'object' && stored.access_token && stored.user?.id) {
          return stored;
        }
      } catch (_) {}
    }
    try {
      const raw = globalThis.localStorage?.getItem(SESSION_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.access_token && parsed.user?.id) {
        return parsed;
      }
    } catch (_) {}
    return null;
  }

  _writeStoredSession(session) {
    this.session = session;
    const sdkStorage = globalThis.OpenDesignGameSDK?.storage;
    if (sdkStorage?.setJson) {
      void Promise.resolve(sdkStorage.setJson(SESSION_STORAGE_KEY, session || null)).catch(() => {});
    }
    try {
      if (session) {
        globalThis.localStorage?.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
      } else {
        globalThis.localStorage?.removeItem(SESSION_STORAGE_KEY);
      }
    } catch (_) {}
  }

  async _fetchJson(path, { method = 'GET', body = null, auth = false, extraHeaders = {} } = {}) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null;

    const headers = {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      ...extraHeaders,
    };
    if (body !== null) {
      headers['Content-Type'] = 'application/json';
    }
    if (auth && this.session?.access_token) {
      headers.Authorization = `Bearer ${this.session.access_token}`;
    }

    try {
      const res = await fetch(`${SUPABASE_URL}${path}`, {
        method,
        headers,
        body: body !== null ? JSON.stringify(body) : undefined,
        signal: controller?.signal,
      });
      const text = await res.text();
      let json = null;
      if (text) {
        try {
          json = JSON.parse(text);
        } catch (_) {
          json = { message: text };
        }
      }
      return { ok: res.ok, status: res.status, data: json };
    } catch (err) {
      const isAbort = err?.name === 'AbortError';
      return {
        ok: false,
        status: 0,
        data: { error: isAbort ? 'Cloud request timed out. Check your network connection.' : 'Unable to reach cloud service. Running in local mode.' },
      };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async _ensureFreshSession() {
    if (!this.session) return false;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!this.session.expires_at || this.session.expires_at - nowSec > 90) {
      return true;
    }
    if (!this.session.refresh_token) {
      this._writeStoredSession(null);
      return false;
    }
    const res = await this._fetchJson('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      body: { refresh_token: this.session.refresh_token },
    });
    if (!res.ok || !res.data?.access_token) {
      this._writeStoredSession(null);
      this.profile = null;
      this.records = [];
      return false;
    }
    this._saveAuthResponse(res.data);
    return true;
  }

  _saveAuthResponse(data) {
    const expiresAt =
      typeof data.expires_at === 'number'
        ? data.expires_at
        : Math.floor(Date.now() / 1000) + (Number(data.expires_in) || 3600);
    this._writeStoredSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: expiresAt,
      user: {
        id: data.user?.id,
      },
    });
  }

  /**
   * Restores a previously saved session.
   * Performs ZERO network calls when no local session exists (guest boot stays 100% offline-safe).
   */
  async restoreSession() {
    const stored = await this._readStoredSession();
    if (!stored) {
      this.session = null;
      this.profile = null;
      this.records = [];
      return { signedIn: false, profile: null, records: [] };
    }
    this.session = stored;
    const valid = await this._ensureFreshSession();
    if (!valid) {
      return { signedIn: false, profile: null, records: [] };
    }
    const loaded = await this.fetchMyProfileAndRecords();
    if (!loaded.ok) {
      if (loaded.status === 401 || loaded.status === 403) {
        this._writeStoredSession(null);
        this.profile = null;
        this.records = [];
        return { signedIn: false, profile: null, records: [] };
      }
      return { signedIn: true, profile: this.profile, records: this.records, offline: true };
    }
    return { signedIn: true, profile: this.profile, records: this.records };
  }

  async checkUsernameAvailable(username) {
    const v = validateUsername(username);
    if (!v.ok) return { ok: false, available: false, error: v.error };
    const encoded = encodeURIComponent(v.usernameLower);
    const res = await this._fetchJson(`/rest/v1/profiles?username_lower=eq.${encoded}&select=id&limit=1`);
    if (!res.ok) {
      return { ok: false, available: false, error: mapSupabaseError(res.status, res.data) };
    }
    const rows = Array.isArray(res.data) ? res.data : [];
    return { ok: true, available: rows.length === 0 };
  }

  async register(username, password, avatarId = 'spire') {
    const uCheck = validateUsername(username);
    if (!uCheck.ok) return { ok: false, error: uCheck.error };
    const pCheck = validatePassword(password);
    if (!pCheck.ok) return { ok: false, error: pCheck.error };
    const safeAvatar = AVATARS.some((a) => a.id === avatarId) ? avatarId : 'spire';

    const avail = await this.checkUsernameAvailable(uCheck.username);
    if (avail.ok && !avail.available) {
      return { ok: false, error: 'This username is already registered. Please sign in or pick another.' };
    }

    const email = await deriveAuthEmail(uCheck.username);
    const res = await this._fetchJson('/auth/v1/signup', {
      method: 'POST',
      body: {
        email,
        password: pCheck.password,
        data: {
          username: uCheck.username,
          avatar_id: safeAvatar,
        },
      },
    });

    if (!res.ok) {
      return { ok: false, error: mapSupabaseError(res.status, res.data, 'Registration failed. Please try again.') };
    }

    if (!res.data?.access_token) {
      return {
        ok: false,
        needsEmailConfirmOff: true,
        error: 'Account created, but email confirmation is enabled in Supabase. Disable Confirm email in Dashboard to sign in immediately.',
      };
    }

    this._saveAuthResponse(res.data);
    await this.fetchMyProfileAndRecords();
    return { ok: true, profile: this.profile, records: this.records };
  }

  async login(username, password) {
    const uCheck = validateUsername(username);
    if (!uCheck.ok) return { ok: false, error: uCheck.error };
    const pCheck = validatePassword(password);
    if (!pCheck.ok) return { ok: false, error: pCheck.error };

    const email = await deriveAuthEmail(uCheck.username);
    const res = await this._fetchJson('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: {
        email,
        password: pCheck.password,
      },
    });

    if (!res.ok || !res.data?.access_token) {
      return { ok: false, error: mapSupabaseError(res.status, res.data, 'Sign-in failed. Check your username and password.') };
    }

    this._saveAuthResponse(res.data);
    await this.fetchMyProfileAndRecords();
    return { ok: true, profile: this.profile, records: this.records };
  }

  async logout() {
    if (this.session?.access_token) {
      await this._fetchJson('/auth/v1/logout', { method: 'POST', auth: true }).catch(() => {});
    }
    this._writeStoredSession(null);
    this.profile = null;
    this.records = [];
    return { ok: true };
  }

  signIn(username, password) {
    return this.login(username, password);
  }

  signOut() {
    return this.logout();
  }

  async fetchMyProfileAndRecords() {
    if (!this.isSignedIn()) return { ok: false, status: 401, error: 'Not signed in' };
    const fresh = await this._ensureFreshSession();
    if (!fresh) return { ok: false, status: 401, error: 'Session expired' };

    const uid = encodeURIComponent(this.session.user.id);
    const [profRes, recRes] = await Promise.all([
      this._fetchJson(`/rest/v1/profiles?id=eq.${uid}&select=*&limit=1`, { auth: true }),
      this._fetchJson(`/rest/v1/chapter_records?user_id=eq.${uid}&select=*&order=chapter_id.asc`, { auth: true }),
    ]);

    if (!profRes.ok) {
      return { ok: false, status: profRes.status, error: mapSupabaseError(profRes.status, profRes.data) };
    }
    this.profile = Array.isArray(profRes.data) && profRes.data[0] ? profRes.data[0] : null;
    this.records = recRes.ok && Array.isArray(recRes.data) ? recRes.data : [];
    return { ok: true, profile: this.profile, records: this.records };
  }

  async updateAvatar(avatarId) {
    if (!this.isSignedIn()) return { ok: false, error: 'Please sign in first' };
    if (!AVATARS.some((a) => a.id === avatarId)) return { ok: false, error: 'Invalid emblem' };
    const fresh = await this._ensureFreshSession();
    if (!fresh) return { ok: false, error: 'Session expired. Please sign in again.' };

    const uid = encodeURIComponent(this.session.user.id);
    const res = await this._fetchJson(`/rest/v1/profiles?id=eq.${uid}`, {
      method: 'PATCH',
      auth: true,
      extraHeaders: { Prefer: 'return=representation' },
      body: { avatar_id: avatarId },
    });
    if (!res.ok) {
      return { ok: false, error: mapSupabaseError(res.status, res.data, 'Failed to update emblem') };
    }
    if (Array.isArray(res.data) && res.data[0]) {
      this.profile = res.data[0];
    } else if (this.profile) {
      this.profile.avatar_id = avatarId;
    }
    return { ok: true, profile: this.profile };
  }

  async mergeLocalProgress(localSave) {
    if (!this.isSignedIn()) return { ok: false, error: 'Not signed in' };
    const fresh = await this._ensureFreshSession();
    if (!fresh) return { ok: false, error: 'Session expired' };

    const recordsPayload = [];
    const bestTimes = localSave?.bestTimesMs || {};
    const bestMoves = localSave?.bestMoves || {};
    for (const [idStr, ms] of Object.entries(bestTimes)) {
      const chapterId = Number(idStr);
      const timeMs = Math.round(Number(ms));
      if (chapterId >= 1 && chapterId <= 12 && Number.isFinite(timeMs) && timeMs >= 500) {
        const movesVal = Number(bestMoves[idStr]);
        recordsPayload.push({
          chapter_id: chapterId,
          best_time_ms: timeMs,
          best_moves: Number.isFinite(movesVal) && movesVal >= 1 ? Math.round(movesVal) : null,
        });
      }
    }

    const res = await this._fetchJson('/rest/v1/rpc/merge_local_progress', {
      method: 'POST',
      auth: true,
      body: {
        p_unlocked_index: Number(localSave?.unlockedIndex) || 0,
        p_records: recordsPayload,
      },
    });
    if (!res.ok) {
      return { ok: false, error: mapSupabaseError(res.status, res.data, 'Failed to merge local progress') };
    }
    await this.fetchMyProfileAndRecords();
    return { ok: true, merged: res.data?.merged || 0, profile: this.profile, records: this.records };
  }

  async recordChapterClear({ chapterId, timeMs, moves = null, illusions = 0, unlockedIndex = 0 }) {
    if (!this.isSignedIn()) return { ok: false, skipped: true };
    const fresh = await this._ensureFreshSession();
    if (!fresh) return { ok: false, error: 'Session expired' };

    const safeTime = Math.max(500, Math.min(86400000, Math.round(timeMs)));
    const res = await this._fetchJson('/rest/v1/rpc/record_chapter_clear', {
      method: 'POST',
      auth: true,
      body: {
        p_chapter_id: Number(chapterId),
        p_time_ms: safeTime,
        p_moves: typeof moves === 'number' && moves >= 1 ? Math.round(moves) : null,
        p_illusions: Math.max(0, Math.round(Number(illusions) || 0)),
        p_unlocked_index: Math.max(0, Math.min(11, Math.round(Number(unlockedIndex) || 0))),
      },
    });
    if (!res.ok) {
      return { ok: false, error: mapSupabaseError(res.status, res.data, 'Failed to sync chapter record') };
    }
    await this.fetchMyProfileAndRecords();
    return { ok: true, record: res.data, profile: this.profile, records: this.records };
  }

  async fetchOverallLeaderboard(limit = 50) {
    const res = await this._fetchJson(
      `/rest/v1/overall_leaderboard?select=*&order=rank.asc&limit=${limit}`,
    );
    if (!res.ok) {
      return { ok: false, rows: [], error: mapSupabaseError(res.status, res.data, 'Failed to load Hall of Fame') };
    }
    return { ok: true, rows: Array.isArray(res.data) ? res.data : [] };
  }

  async fetchProgressLeaderboard(limit = 50) {
    const res = await this._fetchJson(
      `/rest/v1/progress_leaderboard?select=*&order=rank.asc&limit=${limit}`,
    );
    if (!res.ok) {
      return { ok: false, rows: [], error: mapSupabaseError(res.status, res.data, 'Failed to load Progress Board') };
    }
    return { ok: true, rows: Array.isArray(res.data) ? res.data : [] };
  }

  async fetchChapterLeaderboard(chapterId, limit = 50) {
    const cid = Math.max(1, Math.min(12, Number(chapterId) || 1));
    const res = await this._fetchJson(
      `/rest/v1/chapter_leaderboard?chapter_id=eq.${cid}&select=*&order=rank.asc&limit=${limit}`,
    );
    if (!res.ok) {
      return { ok: false, rows: [], error: mapSupabaseError(res.status, res.data, 'Failed to load Chapter Leaderboard') };
    }
    return { ok: true, rows: Array.isArray(res.data) ? res.data : [] };
  }
}
