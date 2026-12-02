// ==========================================================
// Coliz — Monitor do Recém-Nascido
// Dados: sempre salvos no aparelho (localStorage) automaticamente.
// Nuvem: só se a pessoa entrar com Google E permitir. (Firebase Auth + Firestore)
// ==========================================================

// ---------- Utilitários ----------
const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');
const DAY_MS = 24 * 3600 * 1000;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const uid = () => (crypto.randomUUID ? crypto.randomUUID()
  : Date.now().toString(36) + Math.random().toString(36).slice(2, 9));

const fmtTime = (ts) => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const dateStr = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fmtDateBR = (s) => { const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };
const offsetDateStr = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return dateStr(d); };
const dayRange = (s) => {
  const a = parseDate(s);
  return [a.getTime(), new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1).getTime()];
};
const combine = (dStr, tStr) => {
  const [y, m, d] = dStr.split('-').map(Number);
  const [hh, mm] = (tStr || '00:00').split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
};

function fmtDuration(ms) {
  const m = Math.round(ms / 60000);
  if (m < 1) return ms >= 30000 ? '1 min' : '< 1 min';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h}h ${r}min` : `${h}h`;
}
const fmtMMSS = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`; };
const fmtHHMMSS = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
};
const fmtAgo = (ms) => (ms < 60000 ? 'agora há pouco' : `há ${fmtDuration(ms)}`);

function babyAgeLabel(birthStr) {
  if (!birthStr) return '';
  const birth = parseDate(birthStr), now = new Date();
  const days = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - birth) / DAY_MS);
  if (days < 0) return 'ainda não nasceu 💛';
  if (days === 0) return 'nasceu hoje';
  if (days < 31) return `${days} ${days === 1 ? 'dia' : 'dias'}`;
  let months = (now.getFullYear() - birth.getFullYear()) * 12 + now.getMonth() - birth.getMonth();
  const anchor = new Date(birth.getFullYear(), birth.getMonth() + months, birth.getDate());
  if (anchor > now) months--;
  const rest = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate())
    - new Date(birth.getFullYear(), birth.getMonth() + months, birth.getDate())) / DAY_MS);
  if (months >= 12) {
    const y = Math.floor(months / 12), mo = months % 12;
    return `${y} ${y === 1 ? 'ano' : 'anos'}${mo ? ` e ${mo} ${mo === 1 ? 'mês' : 'meses'}` : ''}`;
  }
  return `${months} ${months === 1 ? 'mês' : 'meses'}${rest ? ` e ${rest} ${rest === 1 ? 'dia' : 'dias'}` : ''}`;
}
const babyAgeDays = (birthStr) => (birthStr ? Math.floor((Date.now() - parseDate(birthStr)) / DAY_MS) : 0);

// ---------- Ícones ----------
const ICON = {
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2m2 0l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6M10 11v6M14 11v6"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/></svg>',
  cloud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M18 10a6 6 0 00-11.6-1.5A4.5 4.5 0 007 18h11a4 4 0 000-8z"/></svg>',
  google: '<svg viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',
};

const EVENT_EMOJI = { feed: '🍼', sleep: '🌙', diaper: '🧷' };
const EXTRA_EMOJI = { Banho: '🛁', Vitamina: '💊', Cólica: '😢', Nota: '📝' };
const DIAPER_EMOJI = { Xixi: '💧', Cocô: '💩', Mista: '💧💩', Ambos: '💧💩' };
function eventEmoji(ev) {
  if (ev.type === 'extra') return EXTRA_EMOJI[ev.detail] || '📝';
  if (ev.type === 'diaper') return DIAPER_EMOJI[ev.detail] || '🧷';
  return EVENT_EMOJI[ev.type] || '•';
}
const evDuration = (ev) => (ev.durMs != null ? ev.durMs : Math.max(0, ev.endTime - ev.startTime));

// ==========================================================
// ESTADO + PERSISTÊNCIA LOCAL
// ==========================================================
const KEY = 'coliz_app_data_v3';     // mesma chave da versão anterior: não perde dados já salvos
const PREF_KEY = 'coliz_prefs_v1';   // preferências deste aparelho (tema, aba, permissão da nuvem)
const SYNC_FIELDS = ['babyName', 'babyBirthDate', 'babyPhoto', 'events', 'waterByDate', 'activeFeed', 'activeSleep'];

const defaultState = () => ({
  babyName: 'Liz',
  babyBirthDate: offsetDateStr(-18),
  babyPhoto: null,
  events: [],
  waterByDate: {},
  activeFeed: null,
  activeSleep: null,
  updatedAt: 0,
});

function loadState() {
  const base = defaultState();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const p = JSON.parse(raw);
    const st = { ...base };
    SYNC_FIELDS.forEach((k) => { if (p[k] !== undefined) st[k] = p[k]; });
    st.updatedAt = Number(p.updatedAt) || 0;
    if (!Array.isArray(st.events)) st.events = [];
    if (!st.waterByDate || typeof st.waterByDate !== 'object') st.waterByDate = {};
    st._legacyDark = p.darkMode === true;
    return st;
  } catch (e) {
    console.warn('Não foi possível ler os dados locais:', e);
    return base;
  }
}

function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
    return { theme: p.theme ?? null, tab: p.tab || 'today', consent: p.consent || {} };
  } catch (e) { return { theme: null, tab: 'today', consent: {} }; }
}

let state = loadState();
const prefs = loadPrefs();
if (prefs.theme === null && state._legacyDark) prefs.theme = 'dark';
delete state._legacyDark;

const ui = {
  side: 'Peito Esquerdo',
  analysisDate: dateStr(Date.now()),
  reportDate: dateStr(Date.now()),
};
let storageWarned = false;

function persistLocal() {
  try {
    const out = {};
    SYNC_FIELDS.forEach((k) => { out[k] = state[k]; });
    out.updatedAt = state.updatedAt;
    localStorage.setItem(KEY, JSON.stringify(out));
  } catch (e) {
    if (!storageWarned) { storageWarned = true; toast('⚠️ Não foi possível salvar neste aparelho (armazenamento bloqueado ou cheio).'); }
  }
}
function persistPrefs() { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) { /* ignora */ } }

function save() {
  state.updatedAt = Date.now();
  persistLocal();
  cloud.scheduleSave();
}

// ==========================================================
// NUVEM (Firebase) — só ativa com login Google + permissão
// ==========================================================
const cloud = {
  available: false,       // firebase-config.js preenchido e SDK carregado
  user: null,
  status: 'local',        // local | syncing | cloud | error
  api: null,
  db: null,
  auth: null,
  unsub: null,
  timer: null,
  syncing: false,

  consent() { return !!(this.user && prefs.consent[this.user.uid] === true); },

  setStatus(s) { this.status = s; renderCloudBadge(); refreshCloudSection(); },

  async init() {
    const cfg = window.COLIZ_FIREBASE_CONFIG;
    if (!cfg || !cfg.apiKey || !cfg.projectId) return;     // não configurado → modo local
    try {
      const base = 'https://www.gstatic.com/firebasejs/11.6.1/';
      const [appM, authM, fsM] = await Promise.all([
        import(base + 'firebase-app.js'),
        import(base + 'firebase-auth.js'),
        import(base + 'firebase-firestore.js'),
      ]);
      const app = appM.initializeApp(cfg);
      this.auth = authM.getAuth(app);
      this.db = fsM.getFirestore(app);
      this.api = { ...authM, ...fsM };
      this.available = true;
      this.api.onAuthStateChanged(this.auth, (u) => this.onAuth(u));
    } catch (e) {
      console.warn('Firebase indisponível, seguindo no modo local:', e);
      this.available = false;
    }
    renderCloudBadge(); refreshCloudSection();
  },

  async onAuth(user) {
    this.user = user || null;
    this.stopSync();
    if (!user) { this.setStatus('local'); return; }
    const c = prefs.consent[user.uid];
    if (c === true) this.startSync();
    else if (c === undefined) openConsentModal();
    else this.setStatus('local');
    renderCloudBadge(); refreshCloudSection();
  },

  async signIn() {
    if (!this.available) return;
    const provider = new this.api.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      await this.api.signInWithPopup(this.auth, provider);
    } catch (e) {
      if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') {
        try { await this.api.signInWithRedirect(this.auth, provider); return; } catch (e2) { e = e2; }
      }
      if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return;
      const msg = e.code === 'auth/unauthorized-domain'
        ? 'Este endereço ainda não está autorizado no Firebase (veja o README).'
        : 'Não foi possível entrar com o Google. Tente de novo.';
      console.warn(e); toast(msg);
    }
  },

  async signOut() {
    if (!this.available) return;
    this.stopSync();
    await this.api.signOut(this.auth);
    toast('Você saiu da conta. Seus registros continuam neste aparelho.');
  },

  docRef() { return this.api.doc(this.db, 'coliz_users', this.user.uid); },

  payload() {
    const data = {};
    SYNC_FIELDS.forEach((k) => { data[k] = state[k] === undefined ? null : state[k]; });
    return { data: JSON.parse(JSON.stringify(data)), updatedAt: state.updatedAt, email: this.user.email || null, v: 3 };
  },

  async startSync() {
    if (!this.consent() || this.syncing) return;
    this.syncing = true;
    this.setStatus('syncing');
    try {
      const ref = this.docRef();
      const snap = await this.api.getDoc(ref);
      if (snap.exists()) {
        const remote = snap.data();
        if (remote && remote.data) {
          mergeRemote(remote);
          renderAll();
        }
      }
      await this.api.setDoc(ref, this.payload());
      this.unsub = this.api.onSnapshot(ref, (s) => this.onRemote(s), (err) => {
        console.warn(err); this.setStatus('error');
      });
      this.setStatus('cloud');
    } catch (e) {
      console.warn('Falha ao sincronizar:', e);
      this.setStatus('error');
      toast('Não consegui sincronizar com a nuvem agora. Seus dados estão salvos neste aparelho.');
    } finally { this.syncing = false; }
  },

  onRemote(snap) {
    if (snap.metadata.hasPendingWrites || !snap.exists()) return;
    const remote = snap.data();
    if (remote && remote.data && (remote.updatedAt || 0) > state.updatedAt) {
      SYNC_FIELDS.forEach((k) => { if (remote.data[k] !== undefined) state[k] = remote.data[k]; });
      if (!Array.isArray(state.events)) state.events = [];
      state.waterByDate = state.waterByDate || {};
      state.updatedAt = remote.updatedAt;
      persistLocal();
      renderAll();
    }
    this.setStatus('cloud');
  },

  stopSync() {
    if (this.unsub) { this.unsub(); this.unsub = null; }
    clearTimeout(this.timer);
  },

  scheduleSave() {
    if (!this.consent() || !this.unsub) return;
    this.setStatus('syncing');
    clearTimeout(this.timer);
    this.timer = setTimeout(async () => {
      try { await this.api.setDoc(this.docRef(), this.payload()); this.setStatus('cloud'); }
      catch (e) { console.warn(e); this.setStatus('error'); }
    }, 700);
  },

  async deleteRemote() {
    this.stopSync();
    await this.api.deleteDoc(this.docRef());
  },
};

// Junta o que veio da nuvem com o que já existe no aparelho (primeira conexão)
function mergeRemote(remote) {
  const rd = remote.data || {};
  const remoteNewer = (remote.updatedAt || 0) > (state.updatedAt || 0);
  const map = new Map();
  const ordered = remoteNewer ? [state.events, rd.events || []] : [rd.events || [], state.events];
  ordered.forEach((arr) => arr.forEach((ev) => { if (ev && ev.id) map.set(ev.id, ev); }));
  const water = { ...(rd.waterByDate || {}) };
  Object.entries(state.waterByDate || {}).forEach(([d, n]) => { water[d] = Math.max(water[d] || 0, n || 0); });
  if (remoteNewer) {
    ['babyName', 'babyBirthDate', 'babyPhoto', 'activeFeed', 'activeSleep'].forEach((k) => {
      if (rd[k] !== undefined) state[k] = rd[k];
    });
  }
  state.events = [...map.values()].sort((a, b) => a.startTime - b.startTime);
  state.waterByDate = water;
  state.updatedAt = Math.max(state.updatedAt || 0, remote.updatedAt || 0);
  persistLocal();
}

// ==========================================================
// TEMA, TOAST, MODAL
// ==========================================================
function applyTheme() {
  const dark = prefs.theme ? prefs.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = dark ? '#121316' : '#FFF9F5';
}

let toastTimer;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

let modalOnClose = null;
function openModal(html, onClose) {
  $('modal-content').innerHTML = html;
  $('modal-backdrop').hidden = false;
  modalOnClose = onClose || null;
  const first = $('modal-content').querySelector('input:not([type=file]):not([type=checkbox]), select');
  if (first && matchMedia('(pointer: fine)').matches) first.focus();
}
function closeModal() {
  $('modal-backdrop').hidden = true;
  $('modal-content').innerHTML = '';
  if (modalOnClose) { const f = modalOnClose; modalOnClose = null; f(); }
}
const isModalOpen = () => !$('modal-backdrop').hidden;

// ==========================================================
// CÁLCULOS
// ==========================================================
function dayStats(dStr) {
  const [s, e] = dayRange(dStr);
  const byStart = (a, b) => a.startTime - b.startTime;
  const evs = state.events.filter((ev) => ev.startTime >= s && ev.startTime < e).sort(byStart);
  const feeds = evs.filter((x) => x.type === 'feed');
  const diapers = evs.filter((x) => x.type === 'diaper');
  const sleeps = state.events.filter((x) => x.type === 'sleep' && x.endTime > s && x.startTime < e).sort(byStart);
  const sleepMs = sleeps.reduce((sum, x) => sum + Math.max(0, Math.min(x.endTime, e) - Math.max(x.startTime, s)), 0);
  const longestSleep = sleeps.reduce((m, x) => Math.max(m, Math.min(x.endTime, e) - Math.max(x.startTime, s)), 0);
  const feedMs = feeds.reduce((sum, x) => sum + evDuration(x), 0);
  let avgInterval = null;
  if (feeds.length > 1) {
    let total = 0;
    for (let i = 1; i < feeds.length; i++) total += feeds[i].startTime - feeds[i - 1].startTime;
    avgInterval = total / (feeds.length - 1);
  }
  const countD = (names) => diapers.filter((x) => names.includes(x.detail)).length;
  return {
    s, e, evs, feeds, diapers, sleeps, sleepMs, longestSleep, feedMs, avgInterval,
    xixi: countD(['Xixi']), coco: countD(['Cocô']), mista: countD(['Mista', 'Ambos']),
    water: state.waterByDate[dStr] || 0,
    bottleMl: feeds.reduce((sum, x) => sum + (x.ml || 0), 0),
  };
}

function eventExtraInfo(ev) {
  const parts = [];
  if (ev.type === 'feed') {
    parts.push(fmtDuration(evDuration(ev)));
    if (ev.ml) parts.push(`${ev.ml} ml`);
  } else if (ev.type === 'sleep') {
    parts.push(fmtDuration(evDuration(ev)));
  } else if (ev.type === 'extra' && ev.note) {
    parts.push(ev.note);
  }
  return parts.join(' · ');
}
function eventTimeRange(ev) {
  if (ev.type === 'feed' || ev.type === 'sleep') {
    const crosses = dateStr(ev.endTime) !== dateStr(ev.startTime);
    return `${fmtTime(ev.startTime)} → ${fmtTime(ev.endTime)}${crosses ? ' (+1 dia)' : ''}`;
  }
  return fmtTime(ev.startTime);
}

// ==========================================================
// RENDER
// ==========================================================
function renderCloudBadge() {
  const el = $('cloud-status-badge');
  if (!el) return;
  const map = {
    local: ['', ICON.phone, 'Salvando automaticamente neste aparelho'],
    cloud: ['is-cloud', ICON.cloud, 'Sincronizado com a nuvem (Google)'],
    syncing: ['is-syncing', ICON.cloud, 'Sincronizando…'],
    error: ['is-error', ICON.cloud, 'Erro de sincronização — dados seguros neste aparelho'],
  };
  const [cls, icon, title] = map[cloud.status] || map.local;
  el.className = `cloud-badge ${cls}`;
  el.innerHTML = icon;
  el.title = title;
  const lbl = $('clock-sync-label');
  if (lbl) lbl.textContent = cloud.status === 'cloud' ? 'Na nuvem' : cloud.status === 'syncing' ? 'Sincronizando' : 'Neste aparelho';
}

function renderAvatar() {
  const box = $('header-avatar-box');
  const initial = esc((state.babyName || 'B').trim().charAt(0).toUpperCase() || 'B');
  box.innerHTML = state.babyPhoto ? `<img src="${esc(state.babyPhoto)}" alt="Foto de ${esc(state.babyName)}" />` : initial;
}

function renderHeader() {
  const tz = (() => { try { const z = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; return z.split('/').pop().replace(/_/g, ' '); } catch (e) { return ''; } })();
  $('live-local-clock').textContent = `${fmtTime(Date.now())} • Horário local${tz ? ` (${tz})` : ''}`;
  $('header-baby-subtitle').textContent = `${state.babyName || 'Bebê'} · ${babyAgeLabel(state.babyBirthDate)}`;

  // Última mamada
  const lastFeed = [...state.events].filter((e) => e.type === 'feed').sort((a, b) => b.startTime - a.startTime)[0];
  $('chip-last-feed').textContent = state.activeFeed ? 'Mamando agora 💛'
    : lastFeed ? fmtAgo(Date.now() - lastFeed.startTime) : '—';

  // Janela de sono: tempo dormindo ou acordado
  const lastSleep = [...state.events].filter((e) => e.type === 'sleep').sort((a, b) => b.endTime - a.endTime)[0];
  if (state.activeSleep) {
    $('chip-sleep-label').textContent = '🌙 Dormindo';
    $('chip-sleep-window').textContent = fmtDuration(Date.now() - state.activeSleep.startTime);
  } else {
    $('chip-sleep-label').textContent = '☀️ Acordado';
    $('chip-sleep-window').textContent = lastSleep ? fmtDuration(Math.max(0, Date.now() - lastSleep.endTime)) : '—';
  }
}

function feedElapsed() {
  const f = state.activeFeed;
  if (!f) return 0;
  return f.accumulatedMs + (f.isPaused ? 0 : Date.now() - f.lastResumeTime);
}

function renderFeedCard() {
  const active = state.activeFeed;
  const side = active ? active.side : ui.side;

  document.querySelectorAll('.seg-btn').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.feedSide === side);
    b.disabled = !!active;
  });

  const breastFeeds = state.events.filter((e) => e.type === 'feed' && e.detail !== 'Mamadeira')
    .sort((a, b) => b.startTime - a.startTime);
  const last = breastFeeds[0];
  $('badge-last-left').hidden = !(last && last.detail === 'Peito Esquerdo');
  $('badge-last-right').hidden = !(last && last.detail === 'Peito Direito');

  const anyFeed = [...state.events].filter((e) => e.type === 'feed').sort((a, b) => b.startTime - a.startTime)[0];
  $('last-breast-indicator').textContent = anyFeed
    ? `Último: ${anyFeed.detail} · ${fmtTime(anyFeed.startTime)}` : 'Último: —';

  $('bottle-ml-wrapper').hidden = side !== 'Mamadeira';
}

function renderTimers() {
  // Mamada
  const f = state.activeFeed;
  const status = $('feed-timer-status');
  $('feed-timer-display').textContent = fmtMMSS(feedElapsed());
  $('feed-controls-idle').hidden = !!f;
  $('feed-controls-active').hidden = !f;
  $('btn-adjust-feed-start').hidden = !f;
  if (f) {
    $('btn-feed-pause').textContent = f.isPaused ? 'Retomar' : 'Pausar';
    status.textContent = f.isPaused
      ? `Pausado · iniciado às ${fmtTime(f.startTime)} (${f.side})`
      : `● Iniciado às ${fmtTime(f.startTime)} · ${f.side}`;
    status.classList.toggle('live', !f.isPaused);
    status.classList.toggle('is-pulsing', !f.isPaused);
  } else {
    status.textContent = '';
    status.classList.remove('live', 'is-pulsing');
  }

  // Sono
  const s = state.activeSleep;
  const sStatus = $('sleep-timer-status');
  const btn = $('btn-sleep-toggle');
  $('sleep-timer-display').textContent = s ? fmtHHMMSS(Date.now() - s.startTime) : '00:00:00';
  $('btn-adjust-sleep-start').hidden = !s;
  sStatus.textContent = s ? `● Dormindo desde ${fmtTime(s.startTime)}` : '';
  sStatus.classList.toggle('live', !!s);
  sStatus.classList.toggle('is-pulsing', !!s);
  btn.textContent = s ? 'Acordou · finalizar sono' : 'Iniciar sono';
  btn.classList.toggle('fox', !!s);
  btn.classList.toggle('petrol', !s);
}

function actionButtons(id, size = '') {
  return `
    <button class="mini-btn" data-edit-id="${esc(id)}" aria-label="Editar registro">${ICON.edit}</button>
    <button class="mini-btn del" data-del-id="${esc(id)}" aria-label="Excluir registro">${ICON.trash}</button>`;
}
function bindEventButtons(root) {
  root.querySelectorAll('[data-edit-id]').forEach((b) => { b.onclick = () => openEditEventModal(b.dataset.editId); });
  root.querySelectorAll('[data-del-id]').forEach((b) => { b.onclick = () => confirmDeleteEvent(b.dataset.delId); });
}

function renderToday() {
  const today = dateStr(Date.now());
  const st = dayStats(today);
  $('count-xixi').textContent = st.xixi;
  $('count-coco').textContent = st.coco;
  $('count-mista').textContent = st.mista;
  const n = st.diapers.length;
  $('diaper-today-summary').textContent = `${n} ${n === 1 ? 'troca' : 'trocas'}`;

  const water = st.water;
  $('water-count-label').textContent = `${water}/8`;
  $('water-progress-bar').style.width = `${Math.min(100, (water / 8) * 100)}%`;

  const list = [...st.evs].reverse();
  $('today-events-count').textContent = `${list.length} ${list.length === 1 ? 'registro' : 'registros'}`;
  const el = $('today-activity-list');
  if (!list.length) {
    el.innerHTML = '<div class="empty">Nada registrado hoje ainda. Toque em um botão acima para começar 🧡</div>';
    return;
  }
  el.innerHTML = list.map((ev) => {
    const extra = eventExtraInfo(ev);
    return `
      <div class="item">
        <div class="item-main">
          <span class="item-emoji">${eventEmoji(ev)}</span>
          <div style="min-width:0">
            <div class="item-title">${esc(ev.detail)}${extra ? ` <small>· ${esc(extra)}</small>` : ''}</div>
            <div class="item-sub">${eventTimeRange(ev)}</div>
          </div>
        </div>
        <div class="item-actions">${actionButtons(ev.id)}</div>
      </div>`;
  }).join('');
  bindEventButtons(el);
}

// ----- Análise -----
function buildChart(dStr, st) {
  const W = 480, left = 0, right = 480, span = right - left;
  const xAt = (ts) => left + ((ts - st.s) / (st.e - st.s)) * span;
  const rows = [
    { label: 'Sono', y: 8, cls: 'ch-sleep' },
    { label: 'Mamada', y: 44, cls: 'ch-feed' },
  ];
  let g = '';
  for (let h = 0; h <= 24; h += 3) {
    const x = left + (h / 24) * span;
    g += `<line class="ch-grid" x1="${x}" y1="0" x2="${x}" y2="96"/>`;
    g += `<text class="ch-label" x="${x}" y="112" text-anchor="${h === 0 ? 'start' : h === 24 ? 'end' : 'middle'}">${pad(h % 24)}h</text>`;
  }
  rows.forEach((r) => { g += `<rect class="ch-track" x="${left}" y="${r.y}" width="${span}" height="28" rx="8"/>`; });

  st.sleeps.forEach((ev) => {
    const a = Math.max(ev.startTime, st.s), b = Math.min(ev.endTime, st.e);
    g += `<rect class="ch-sleep" x="${xAt(a)}" y="8" width="${Math.max(3, xAt(b) - xAt(a))}" height="28" rx="6"><title>Sono ${fmtTime(ev.startTime)}–${fmtTime(ev.endTime)}</title></rect>`;
  });
  st.feeds.forEach((ev) => {
    const w = Math.max(5, (evDuration(ev) / (st.e - st.s)) * span);
    g += `<rect class="ch-feed" x="${Math.min(xAt(ev.startTime), right - w)}" y="44" width="${w}" height="28" rx="6"><title>${esc(ev.detail)} ${fmtTime(ev.startTime)} (${fmtDuration(evDuration(ev))})</title></rect>`;
  });
  st.diapers.forEach((ev) => {
    g += `<circle class="ch-diaper" cx="${xAt(ev.startTime)}" cy="86" r="4.5"><title>${esc(ev.detail)} ${fmtTime(ev.startTime)}</title></circle>`;
  });
  const now = Date.now();
  if (now >= st.s && now < st.e) g += `<line class="ch-now" x1="${xAt(now)}" y1="0" x2="${xAt(now)}" y2="96"/>`;

  return `<svg viewBox="0 0 ${W} 120" role="img" aria-label="Gráfico do ritmo das 24 horas">${g}</svg>`;
}

function buildInsights(dStr, st) {
  const isToday = dStr === dateStr(Date.now());
  const age = babyAgeDays(state.babyBirthDate);
  const name = esc(state.babyName || 'o bebê');
  const out = [];

  if (!st.evs.length && !st.sleeps.length) {
    return ['Ainda não há registros neste dia. Quando você anotar mamadas, sonecas e fraldas, o resumo aparece aqui 🧡'];
  }

  if (st.feeds.length) {
    let t = `${name} mamou <b>${st.feeds.length} ${st.feeds.length === 1 ? 'vez' : 'vezes'}</b>${isToday ? ' até agora' : ''}`;
    if (st.avgInterval) t += `, em média a cada <b>${fmtDuration(st.avgInterval)}</b>`;
    t += '.';
    if (!isToday && age >= 0 && age < 90) {
      if (st.feeds.length >= 8) t += ' Isso está dentro do que costuma ser esperado para recém-nascidos (8 a 12 mamadas por dia).';
      else t += ' Alguns bebês mamam menos vezes e por mais tempo; se tiver dúvida, vale conversar com o pediatra.';
    }
    out.push(t);
    if (st.bottleMl) out.push(`Foram <b>${st.bottleMl} ml</b> de mamadeira.`);
  } else {
    out.push('Nenhuma mamada registrada neste dia.');
  }

  if (st.sleepMs) {
    out.push(`O sono somou <b>${fmtDuration(st.sleepMs)}</b> em ${st.sleeps.length} ${st.sleeps.length === 1 ? 'período' : 'períodos'}; o mais longo durou <b>${fmtDuration(st.longestSleep)}</b>.`);
  }

  if (st.diapers.length) {
    const wet = st.xixi + st.mista;
    let t = `Foram <b>${st.diapers.length}</b> ${st.diapers.length === 1 ? 'troca' : 'trocas'} (${wet} com xixi, ${st.coco + st.mista} com cocô).`;
    if (!isToday && age >= 5 && age < 60 && wet < 6) t += ' Em geral, a partir da primeira semana esperam-se cerca de 6 ou mais fraldas molhadas por dia; se estiver preocupada, converse com o pediatra.';
    out.push(t);
  }

  if (isToday) {
    out.push(st.water >= 8 ? 'Você bateu a meta de água de hoje. Parabéns, mamãe! 💧🎉'
      : `Você está com <b>${st.water}/8</b> copos de água. Que tal um copinho agora? 💧`);
  }
  return out;
}

function renderAnalysis() {
  $('analysis-date-picker').value = ui.analysisDate;
  const st = dayStats(ui.analysisDate);
  $('stat-feeds-count').textContent = st.feeds.length;
  $('stat-feeds-duration').textContent = `${fmtDuration(st.feedMs)} no total`;
  $('stat-sleep-duration').textContent = fmtDuration(st.sleepMs);
  $('stat-sleep-count').textContent = `${st.sleeps.length} ${st.sleeps.length === 1 ? 'soneca' : 'sonecas'}`;
  $('stat-diapers-total').textContent = st.diapers.length;
  $('stat-diapers-detail').textContent = `${st.xixi} xixi · ${st.coco} cocô${st.mista ? ` · ${st.mista} mista` : ''}`;
  $('stat-feed-interval').textContent = st.avgInterval ? fmtDuration(st.avgInterval) : '—';
  $('chart-24h-container').innerHTML = buildChart(ui.analysisDate, st);
  $('analysis-insights').innerHTML = buildInsights(ui.analysisDate, st).map((t) => `<p>${t}</p>`).join('');
}

// ----- Relatório -----
function buildReportText(dStr) {
  const st = dayStats(dStr);
  const name = state.babyName || 'Bebê';
  const lines = [
    `🦊 *Coliz — Relatório de ${name}*`,
    `📅 ${fmtDateBR(dStr)} · ${babyAgeLabel(state.babyBirthDate)}`,
    '',
    `🍼 Mamadas: ${st.feeds.length}${st.feeds.length ? ` (${fmtDuration(st.feedMs)} no total${st.avgInterval ? `, a cada ~${fmtDuration(st.avgInterval)}` : ''})` : ''}`,
  ];
  if (st.bottleMl) lines.push(`   Mamadeira: ${st.bottleMl} ml`);
  lines.push(`🌙 Sono: ${fmtDuration(st.sleepMs)} em ${st.sleeps.length} ${st.sleeps.length === 1 ? 'período' : 'períodos'}`);
  lines.push(`🧷 Fraldas: ${st.diapers.length} (${st.xixi} xixi · ${st.coco} cocô · ${st.mista} mista)`);
  lines.push('', '*Linha do tempo*');
  if (!st.evs.length) lines.push('Sem registros.');
  st.evs.forEach((ev) => {
    const extra = eventExtraInfo(ev);
    lines.push(`${fmtTime(ev.startTime)} ${eventEmoji(ev)} ${ev.detail}${extra ? ` — ${extra}` : ''}`);
  });
  return lines.join('\n');
}

function renderReport() {
  const dStr = ui.reportDate;
  $('report-date-picker').value = dStr;
  $('btn-report-today').classList.toggle('is-active', dStr === dateStr(Date.now()));
  $('btn-report-yesterday').classList.toggle('is-active', dStr === offsetDateStr(-1));

  const st = dayStats(dStr);
  $('report-summary-card').innerHTML = `
    <div class="report-head">
      <img src="logo.svg" alt="" />
      <div>
        <h3>${esc(state.babyName || 'Bebê')}</h3>
        <span class="muted">${fmtDateBR(dStr)} · ${esc(babyAgeLabel(state.babyBirthDate))}</span>
      </div>
    </div>
    <div class="report-rows">
      <div class="report-row"><span>🍼 Mamadas</span><strong>${st.feeds.length} · ${fmtDuration(st.feedMs)}${st.avgInterval ? ` · a cada ${fmtDuration(st.avgInterval)}` : ''}</strong></div>
      ${st.bottleMl ? `<div class="report-row"><span>🍼 Mamadeira</span><strong>${st.bottleMl} ml</strong></div>` : ''}
      <div class="report-row"><span>🌙 Sono</span><strong>${fmtDuration(st.sleepMs)} · ${st.sleeps.length} ${st.sleeps.length === 1 ? 'período' : 'períodos'}</strong></div>
      <div class="report-row"><span>🧷 Fraldas</span><strong>${st.diapers.length} · ${st.xixi} xixi · ${st.coco} cocô${st.mista ? ` · ${st.mista} mista` : ''}</strong></div>
      <div class="report-row"><span>🥤 Água da mamãe</span><strong>${st.water}/8 copos</strong></div>
    </div>`;

  const tl = $('report-timeline');
  if (!st.evs.length) { tl.innerHTML = '<div class="empty">Sem registros neste dia.</div>'; return; }
  tl.innerHTML = st.evs.map((ev) => {
    const extra = eventExtraInfo(ev);
    const isSpan = ev.type === 'feed' || ev.type === 'sleep';
    return `
      <div class="tl-row">
        <div class="tl-time">${fmtTime(ev.startTime)}</div>
        <div class="tl-card">
          <div class="tl-top">
            <span class="tl-title">${eventEmoji(ev)} ${esc(ev.detail)}</span>
            <span class="item-actions">${actionButtons(ev.id)}</span>
          </div>
          ${isSpan ? `<div class="tl-sub">${eventTimeRange(ev)}</div>` : ''}
          ${extra ? `<div class="tl-note">${esc(extra)}</div>` : ''}
        </div>
      </div>`;
  }).join('');
  bindEventButtons(tl);
}

function renderTabs() {
  ['today', 'analysis', 'report'].forEach((t) => { $(`tab-${t}`).hidden = prefs.tab !== t; });
  document.querySelectorAll('.nav-btn').forEach((b) => {
    const on = b.dataset.tab === prefs.tab;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-current', on ? 'page' : 'false');
  });
}

function renderAll() {
  renderAvatar(); renderHeader(); renderCloudBadge(); renderFeedCard(); renderTimers();
  renderToday(); renderAnalysis(); renderReport(); renderTabs();
}

// ==========================================================
// AÇÕES
// ==========================================================
function startFeed() {
  if (state.activeFeed) return;
  const now = Date.now();
  state.activeFeed = { startTime: now, side: ui.side, isPaused: false, accumulatedMs: 0, lastResumeTime: now };
  save(); renderAll();
}

function togglePauseFeed() {
  const f = state.activeFeed;
  if (!f) return;
  const now = Date.now();
  if (f.isPaused) { f.isPaused = false; f.lastResumeTime = now; }
  else { f.accumulatedMs += now - f.lastResumeTime; f.isPaused = true; }
  save(); renderTimers();
}

function finishFeed() {
  const f = state.activeFeed;
  if (!f) return;
  const elapsed = feedElapsed();
  const ml = f.side === 'Mamadeira' ? (parseInt($('input-bottle-ml').value, 10) || null) : null;
  state.events.push({ id: uid(), type: 'feed', startTime: f.startTime, endTime: Date.now(), durMs: elapsed, detail: f.side, ml });
  state.activeFeed = null;
  $('input-bottle-ml').value = '';
  save(); renderAll();
  toast(`Mamada de ${fmtDuration(elapsed)} registrada 💛`);
}

function toggleSleep() {
  if (state.activeSleep) {
    const s = state.activeSleep, now = Date.now();
    state.events.push({ id: uid(), type: 'sleep', startTime: s.startTime, endTime: now, detail: 'Sono' });
    state.activeSleep = null;
    toast(`Acordou! Dormiu ${fmtDuration(now - s.startTime)} 🌙`);
  } else {
    state.activeSleep = { startTime: Date.now() };
    toast('Boa soneca! Sono iniciado 🌙');
  }
  save(); renderAll();
}

function quickDiaper(type, btn) {
  const now = Date.now();
  state.events.push({ id: uid(), type: 'diaper', startTime: now, endTime: now, detail: type });
  save(); renderAll();
  toast(`Fralda registrada: ${type} às ${fmtTime(now)}`);
  const el = document.querySelector(`[data-diaper="${type}"]`);
  if (el) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
}

function changeWater(delta) {
  const key = dateStr(Date.now());
  const cur = state.waterByDate[key] || 0;
  const next = Math.max(0, Math.min(30, cur + delta));
  if (next === cur) return;
  state.waterByDate[key] = next;
  save(); renderToday();
  if (delta > 0 && next === 8) toast('Meta de água batida! 💧🎉');
}

// ----- Modais de registro -----
const field = (label, inner) => `<div class="field"><label>${label}</label>${inner}</div>`;
const modalButtons = (saveId, label = 'Salvar', cls = 'fox') => `
  <div class="modal-actions">
    <button id="btn-cancel-modal" class="btn ghost">Cancelar</button>
    <button id="${saveId}" class="btn ${cls}">${label}</button>
  </div>`;

function openManualFeedModal() {
  const today = dateStr(Date.now()), now = fmtTime(Date.now());
  openModal(`
    <h3>Mamada anterior</h3>
    <p class="lead">Esqueceu de iniciar? Preencha abaixo.</p>
    <div class="fields">
      ${field('Tipo', `<select id="mf-side"><option>Peito Esquerdo</option><option>Peito Direito</option><option>Mamadeira</option></select>`)}
      ${field('Data', `<input id="mf-date" type="date" value="${today}" max="${today}">`)}
      <div class="two">
        ${field('Início', `<input id="mf-start" type="time" value="${now}">`)}
        ${field('Duração (min)', `<input id="mf-dur" type="number" inputmode="numeric" min="1" max="180" value="15">`)}
      </div>
      ${field('Quantidade em ml (se mamadeira)', `<input id="mf-ml" type="number" inputmode="numeric" min="0" max="500" placeholder="Opcional">`)}
    </div>
    ${modalButtons('mf-save')}`);
  $('btn-cancel-modal').onclick = closeModal;
  $('mf-save').onclick = () => {
    const side = $('mf-side').value;
    const startTs = combine($('mf-date').value || today, $('mf-start').value || now);
    const dur = Math.max(1, parseInt($('mf-dur').value, 10) || 10);
    state.events.push({
      id: uid(), type: 'feed', startTime: startTs, endTime: startTs + dur * 60000, durMs: dur * 60000,
      detail: side, ml: side === 'Mamadeira' ? (parseInt($('mf-ml').value, 10) || null) : null,
    });
    save(); closeModal(); renderAll(); toast('Mamada anterior registrada!');
  };
}

function openManualSleepModal() {
  const today = dateStr(Date.now());
  openModal(`
    <h3>Sono anterior</h3>
    <p class="lead">Esqueceu de marcar a soneca? Informe abaixo.</p>
    <div class="fields">
      ${field('Data em que dormiu', `<input id="ms-date" type="date" value="${today}" max="${today}">`)}
      <div class="two">
        ${field('Dormiu às', `<input id="ms-start" type="time" value="${fmtTime(Date.now() - 45 * 60000)}">`)}
        ${field('Acordou às', `<input id="ms-end" type="time" value="${fmtTime(Date.now())}">`)}
      </div>
    </div>
    ${modalButtons('ms-save', 'Salvar', 'petrol')}`);
  $('btn-cancel-modal').onclick = closeModal;
  $('ms-save').onclick = () => {
    const d = $('ms-date').value || today;
    const startTs = combine(d, $('ms-start').value);
    let endTs = combine(d, $('ms-end').value);
    if (endTs <= startTs) endTs += DAY_MS;
    state.events.push({ id: uid(), type: 'sleep', startTime: startTs, endTime: endTs, detail: 'Sono' });
    save(); closeModal(); renderAll(); toast('Sono anterior registrado!');
  };
}

function openManualDiaperModal() {
  const today = dateStr(Date.now()), now = fmtTime(Date.now());
  openModal(`
    <h3>Fralda anterior</h3>
    <p class="lead">Registre uma troca que esqueceu de anotar.</p>
    <div class="fields">
      ${field('Tipo', `<select id="md-type"><option value="Xixi">💧 Xixi</option><option value="Cocô">💩 Cocô</option><option value="Mista">💧💩 Mista</option></select>`)}
      <div class="two">
        ${field('Data', `<input id="md-date" type="date" value="${today}" max="${today}">`)}
        ${field('Horário', `<input id="md-time" type="time" value="${now}">`)}
      </div>
    </div>
    ${modalButtons('md-save')}`);
  $('btn-cancel-modal').onclick = closeModal;
  $('md-save').onclick = () => {
    const ts = combine($('md-date').value || today, $('md-time').value || now);
    state.events.push({ id: uid(), type: 'diaper', startTime: ts, endTime: ts, detail: $('md-type').value });
    save(); closeModal(); renderAll(); toast('Troca de fralda registrada!');
  };
}

function openExtraModal(kind) {
  const isNote = kind === 'Nota';
  openModal(`
    <h3>${EXTRA_EMOJI[kind]} ${esc(kind)}</h3>
    <p class="lead">${isNote ? 'Anote o que quiser lembrar (ex.: febre, remédio, observações).' : 'Registrar agora. Se quiser, adicione uma observação.'}</p>
    <div class="fields">
      ${field(isNote ? 'Nota' : 'Observação (opcional)', `<input id="ex-note" type="text" maxlength="200" placeholder="Detalhes…" autocomplete="off">`)}
      ${field('Horário', `<input id="ex-time" type="time" value="${fmtTime(Date.now())}">`)}
    </div>
    ${modalButtons('ex-save', 'Registrar')}`);
  $('btn-cancel-modal').onclick = closeModal;
  $('ex-save').onclick = () => {
    const note = $('ex-note').value.trim();
    if (isNote && !note) { $('ex-note').focus(); toast('Escreva a nota primeiro 🙂'); return; }
    let ts = combine(dateStr(Date.now()), $('ex-time').value || fmtTime(Date.now()));
    if (ts > Date.now() + 60000) ts -= DAY_MS;
    state.events.push({ id: uid(), type: 'extra', startTime: ts, endTime: ts, detail: kind, note });
    save(); closeModal(); renderAll(); toast(`${kind} registrado!`);
  };
  $('ex-note').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('ex-save').click(); });
}

function openAdjustStartModal(kind) {
  const obj = kind === 'feed' ? state.activeFeed : state.activeSleep;
  if (!obj) return;
  openModal(`
    <h3>Ajustar início ${kind === 'feed' ? 'da mamada' : 'do sono'}</h3>
    <p class="lead">Começou alguns minutos antes? O cronômetro recalcula o tempo automaticamente.</p>
    <div class="fields">${field('Horário real de início', `<input id="adj-time" type="time" value="${fmtTime(obj.startTime)}">`)}</div>
    ${modalButtons('adj-save', 'Atualizar')}`);
  $('btn-cancel-modal').onclick = closeModal;
  $('adj-save').onclick = () => {
    const v = $('adj-time').value;
    if (!v) return;
    let ts = combine(dateStr(Date.now()), v);
    if (ts > Date.now() + 60000) ts -= DAY_MS;          // começou antes da meia-noite
    if (kind === 'feed') {
      const f = state.activeFeed;
      f.accumulatedMs = Math.max(0, f.accumulatedMs + (f.startTime - ts));
      f.startTime = ts;
    } else {
      state.activeSleep.startTime = ts;
    }
    save(); closeModal(); renderAll(); toast(`Início ajustado para ${fmtTime(ts)}`);
  };
}

function openEditEventModal(id) {
  const ev = state.events.find((e) => e.id === id);
  if (!ev) return;
  const span = ev.type === 'feed' || ev.type === 'sleep';
  const sel = (v, cur) => (v === cur || (v === 'Mista' && cur === 'Ambos') ? 'selected' : '');
  let extra = '';
  if (ev.type === 'feed') {
    extra = field('Tipo', `<select id="ed-detail">${['Peito Esquerdo', 'Peito Direito', 'Mamadeira'].map((v) => `<option ${sel(v, ev.detail)}>${v}</option>`).join('')}</select>`)
      + field('Quantidade em ml (se mamadeira)', `<input id="ed-ml" type="number" inputmode="numeric" min="0" max="500" value="${ev.ml || ''}" placeholder="Opcional">`);
  } else if (ev.type === 'diaper') {
    extra = field('Tipo de fralda', `<select id="ed-detail">${[['Xixi', '💧 Xixi'], ['Cocô', '💩 Cocô'], ['Mista', '💧💩 Mista']].map(([v, l]) => `<option value="${v}" ${sel(v, ev.detail)}>${l}</option>`).join('')}</select>`);
  } else if (ev.type === 'extra') {
    extra = field('Categoria', `<select id="ed-detail">${Object.keys(EXTRA_EMOJI).map((v) => `<option value="${v}" ${sel(v, ev.detail)}>${EXTRA_EMOJI[v]} ${v}</option>`).join('')}</select>`)
      + field('Observação', `<input id="ed-note" type="text" maxlength="200" value="${esc(ev.note || '')}" placeholder="Detalhes…">`);
  }
  openModal(`
    <h3>Editar registro</h3>
    <p class="lead">${eventEmoji(ev)} ${esc(ev.detail)}</p>
    <div class="fields">
      ${extra}
      ${field('Data', `<input id="ed-date" type="date" value="${dateStr(ev.startTime)}">`)}
      <div class="${span ? 'two' : ''}">
        ${field(span ? 'Início' : 'Horário', `<input id="ed-start" type="time" value="${fmtTime(ev.startTime)}">`)}
        ${span ? field('Término', `<input id="ed-end" type="time" value="${fmtTime(ev.endTime)}">`) : ''}
      </div>
    </div>
    ${modalButtons('ed-save')}`);
  $('btn-cancel-modal').onclick = closeModal;
  $('ed-save').onclick = () => {
    const d = $('ed-date').value || dateStr(ev.startTime);
    const startTs = combine(d, $('ed-start').value || fmtTime(ev.startTime));
    let endTs = startTs;
    if (span) {
      endTs = combine(d, $('ed-end').value || fmtTime(ev.endTime));
      if (endTs <= startTs) endTs += DAY_MS;
    }
    ev.startTime = startTs; ev.endTime = endTs;
    if (span) delete ev.durMs;                          // volta a calcular pela diferença
    const det = $('ed-detail'); if (det) ev.detail = det.value;
    if (ev.type === 'feed') ev.ml = ev.detail === 'Mamadeira' ? (parseInt($('ed-ml').value, 10) || null) : null;
    if (ev.type === 'extra') ev.note = $('ed-note').value.trim();
    save(); closeModal(); renderAll(); toast('Registro atualizado!');
  };
}

function confirmDeleteEvent(id) {
  const ev = state.events.find((e) => e.id === id);
  if (!ev) return;
  openModal(`
    <h3>Excluir registro?</h3>
    <p class="lead">${eventEmoji(ev)} ${esc(ev.detail)} · ${fmtTime(ev.startTime)}<br>Essa ação não pode ser desfeita.</p>
    ${modalButtons('del-confirm', 'Excluir', 'danger')}`);
  $('btn-cancel-modal').onclick = closeModal;
  $('del-confirm').onclick = () => {
    state.events = state.events.filter((e) => e.id !== id);
    save(); closeModal(); renderAll(); toast('Registro excluído');
  };
}

// ==========================================================
// PERFIL, GOOGLE E NUVEM
// ==========================================================
function resizeImage(file, size = 192) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const side = Math.min(img.width, img.height);
      c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('imagem inválida')); };
    img.src = url;
  });
}

function cloudSectionHtml() {
  if (!cloud.available) {
    return `
      <p><strong>Salvando neste aparelho.</strong> Tudo o que você anota é guardado automaticamente no navegador deste celular/computador.</p>
      <p>${window.COLIZ_FIREBASE_CONFIG && window.COLIZ_FIREBASE_CONFIG.apiKey
        ? 'Não consegui carregar o serviço de nuvem agora (sem internet?).'
        : 'O login com Google ainda não foi configurado neste app (veja o README).'}</p>`;
  }
  if (!cloud.user) {
    return `
      <p><strong>Quer guardar na nuvem?</strong> Entre com o Google para acessar os registros em outros aparelhos e não perder nada. Vou pedir sua permissão antes de enviar qualquer dado.</p>
      <button id="btn-google-login" class="btn google block">${ICON.google} Entrar com Google</button>
      <p>Sem login, tudo continua sendo salvo automaticamente neste aparelho.</p>`;
  }
  const u = cloud.user, on = cloud.consent();
  const statusTxt = { cloud: '✅ Sincronizado', syncing: '⏳ Sincronizando…', error: '⚠️ Erro ao sincronizar (dados seguros no aparelho)', local: '📱 Somente neste aparelho' }[cloud.status];
  return `
    <div class="user-row">
      ${u.photoURL ? `<img src="${esc(u.photoURL)}" alt="" referrerpolicy="no-referrer">` : ''}
      <div><b>${esc(u.displayName || 'Conta Google')}</b><small>${esc(u.email || '')}</small></div>
    </div>
    <label class="switch-row">
      <span>Salvar na nuvem<br><small class="muted">${statusTxt}</small></span>
      <span class="switch"><input id="cloud-consent-toggle" type="checkbox" ${on ? 'checked' : ''}><span></span></span>
    </label>
    <p>${on ? 'Seus registros são enviados à sua conta e ficam acessíveis só para você. Mesmo assim, uma cópia segue neste aparelho.'
        : 'A nuvem está desligada: tudo fica salvo apenas neste aparelho.'}</p>
    <div class="btn-row">
      <button id="btn-cloud-delete" class="btn ghost slim" ${on ? '' : 'disabled'}>Apagar da nuvem</button>
      <button id="btn-google-logout" class="btn ghost slim">Sair da conta</button>
    </div>`;
}

function bindCloudSection() {
  const login = $('btn-google-login');
  if (login) login.onclick = () => cloud.signIn();
  const out = $('btn-google-logout');
  if (out) out.onclick = () => cloud.signOut();
  const del = $('btn-cloud-delete');
  if (del) del.onclick = async () => {
    if (!confirm('Apagar os dados salvos na nuvem? Os registros deste aparelho continuam aqui.')) return;
    try { await cloud.deleteRemote(); prefs.consent[cloud.user.uid] = false; persistPrefs(); cloud.setStatus('local'); toast('Dados da nuvem apagados.'); }
    catch (e) { console.warn(e); toast('Não consegui apagar agora. Tente novamente.'); }
  };
  const tg = $('cloud-consent-toggle');
  if (tg) tg.onchange = () => {
    prefs.consent[cloud.user.uid] = tg.checked; persistPrefs();
    if (tg.checked) { cloud.startSync(); toast('Nuvem ativada ☁️'); }
    else { cloud.stopSync(); cloud.setStatus('local'); toast('Nuvem desligada. Salvando só neste aparelho.'); }
  };
}

function refreshCloudSection() {
  const box = $('cloud-section');
  if (!box) return;
  box.innerHTML = cloudSectionHtml();
  bindCloudSection();
}

function openConsentModal() {
  const u = cloud.user;
  openModal(`
    <h3>☁️ Salvar na nuvem?</h3>
    <p class="lead">Olá${u && u.displayName ? `, ${esc(u.displayName.split(' ')[0])}` : ''}! Posso guardar os registros do Coliz na sua conta Google para você acessá-los em outros aparelhos?<br><br>
    Só você tem acesso. Você pode desligar ou apagar tudo da nuvem quando quiser, no seu perfil.</p>
    <div class="modal-actions" style="flex-direction:column">
      <button id="consent-yes" class="btn fox block">Permitir e sincronizar</button>
      <button id="consent-no" class="btn ghost block">Agora não — manter só neste aparelho</button>
    </div>`, () => {
    // fechou sem escolher → trata como "agora não", sem gravar a decisão
    if (cloud.user && prefs.consent[cloud.user.uid] === undefined) cloud.setStatus('local');
  });
  $('consent-yes').onclick = () => {
    prefs.consent[u.uid] = true; persistPrefs(); modalOnClose = null; closeModal();
    cloud.startSync(); toast('Nuvem ativada ☁️');
  };
  $('consent-no').onclick = () => {
    prefs.consent[u.uid] = false; persistPrefs(); modalOnClose = null; closeModal();
    cloud.setStatus('local'); toast('Ok! Seguimos salvando só neste aparelho.');
  };
}

function openProfileModal() {
  let pendingPhoto = state.babyPhoto;
  const photoInner = () => (pendingPhoto ? `<img src="${esc(pendingPhoto)}" alt="Foto">` : esc((state.babyName || 'B').charAt(0).toUpperCase()));
  openModal(`
    <h3>Perfil &amp; nuvem</h3>
    <p class="lead">Dados do bebê e sua conta.</p>
    <div class="photo-row">
      <button id="pf-photo-btn" class="photo-btn" aria-label="Escolher foto">${photoInner()}</button>
      <input id="pf-photo" type="file" accept="image/*" hidden>
      <span class="muted">Toque para escolher uma foto.<br><a href="#" id="pf-photo-remove" style="color:var(--fox-dark)">Remover foto</a></span>
    </div>
    <div class="fields">
      ${field('Nome do bebê', `<input id="pf-name" type="text" maxlength="30" value="${esc(state.babyName)}" autocomplete="off">`)}
      ${field('Data de nascimento', `<input id="pf-birth" type="date" value="${esc(state.babyBirthDate)}" max="${dateStr(Date.now())}">`)}
    </div>
    <button id="pf-save" class="btn fox block">Salvar perfil</button>

    <hr class="divider">
    <div class="section-title">Conta Google &amp; nuvem</div>
    <div id="cloud-section" class="cloud-box"></div>

    <hr class="divider">
    <div class="section-title">Backup</div>
    <div class="btn-row">
      <button id="btn-export" class="btn ghost slim">Exportar (.json)</button>
      <button id="btn-import" class="btn ghost slim">Importar</button>
    </div>
    <input id="pf-import-file" type="file" accept="application/json,.json" hidden>
    <button id="btn-close-profile" class="btn ghost block" style="margin-top:16px">Fechar</button>
  `);
  refreshCloudSection();

  $('btn-close-profile').onclick = closeModal;
  $('pf-photo-btn').onclick = () => $('pf-photo').click();
  $('pf-photo').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try { pendingPhoto = await resizeImage(file); $('pf-photo-btn').innerHTML = photoInner(); }
    catch (err) { toast('Não consegui ler essa imagem.'); }
  };
  $('pf-photo-remove').onclick = (e) => { e.preventDefault(); pendingPhoto = null; $('pf-photo-btn').innerHTML = photoInner(); };
  $('pf-save').onclick = () => {
    state.babyName = $('pf-name').value.trim() || 'Bebê';
    state.babyBirthDate = $('pf-birth').value || state.babyBirthDate;
    state.babyPhoto = pendingPhoto;
    save(); closeModal(); renderAll(); toast('Perfil salvo!');
  };

  $('btn-export').onclick = () => {
    const out = {};
    SYNC_FIELDS.forEach((k) => { out[k] = state[k]; });
    const blob = new Blob([JSON.stringify({ app: 'coliz', exportedAt: new Date().toISOString(), ...out }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `coliz-backup-${dateStr(Date.now())}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $('btn-import').onclick = () => $('pf-import-file').click();
  $('pf-import-file').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data.events)) throw new Error('formato');
      if (!confirm('Importar este backup e substituir os dados atuais deste aparelho?')) return;
      SYNC_FIELDS.forEach((k) => { if (data[k] !== undefined) state[k] = data[k]; });
      save(); closeModal(); renderAll(); toast('Backup importado!');
    } catch (err) { toast('Arquivo de backup inválido.'); }
  };
}

// ==========================================================
// EVENTOS DA INTERFACE + INICIALIZAÇÃO
// ==========================================================
function bindUI() {
  $('btn-toggle-theme').onclick = () => {
    const dark = document.documentElement.dataset.theme === 'dark';
    prefs.theme = dark ? 'light' : 'dark';
    persistPrefs(); applyTheme();
  };
  $('btn-open-profile').onclick = openProfileModal;

  document.querySelectorAll('.nav-btn').forEach((b) => {
    b.onclick = () => { prefs.tab = b.dataset.tab; persistPrefs(); renderTabs(); window.scrollTo({ top: 0 }); };
  });

  document.querySelectorAll('.seg-btn').forEach((b) => {
    b.onclick = () => { if (state.activeFeed) return; ui.side = b.dataset.feedSide; renderFeedCard(); };
  });
  $('btn-feed-start').onclick = startFeed;
  $('btn-feed-pause').onclick = togglePauseFeed;
  $('btn-feed-finish').onclick = finishFeed;
  $('btn-manual-feed').onclick = openManualFeedModal;
  $('btn-adjust-feed-start').onclick = () => openAdjustStartModal('feed');

  $('btn-sleep-toggle').onclick = toggleSleep;
  $('btn-manual-sleep').onclick = openManualSleepModal;
  $('btn-adjust-sleep-start').onclick = () => openAdjustStartModal('sleep');

  document.querySelectorAll('[data-diaper]').forEach((b) => { b.onclick = () => quickDiaper(b.dataset.diaper, b); });
  $('btn-manual-diaper').onclick = openManualDiaperModal;
  document.querySelectorAll('[data-extra]').forEach((b) => { b.onclick = () => openExtraModal(b.dataset.extra); });

  $('btn-water-plus').onclick = () => changeWater(1);
  $('btn-water-minus').onclick = () => changeWater(-1);

  $('analysis-date-picker').onchange = (e) => { ui.analysisDate = e.target.value || dateStr(Date.now()); renderAnalysis(); };
  $('report-date-picker').onchange = (e) => { ui.reportDate = e.target.value || dateStr(Date.now()); renderReport(); };
  $('btn-report-today').onclick = () => { ui.reportDate = dateStr(Date.now()); renderReport(); };
  $('btn-report-yesterday').onclick = () => { ui.reportDate = offsetDateStr(-1); renderReport(); };

  $('btn-copy-report').onclick = async () => {
    const text = buildReportText(ui.reportDate);
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e2) { /* ignora */ }
      ta.remove();
    }
    toast('Relatório copiado! Cole no WhatsApp 💬');
  };

  $('modal-backdrop').addEventListener('mousedown', (e) => { if (e.target === $('modal-backdrop')) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isModalOpen()) closeModal(); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (!prefs.theme) applyTheme(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { renderHeader(); renderTimers(); } });
}

function init() {
  applyTheme();
  // sugere o lado oposto ao da última mamada no peito
  const last = state.events.filter((e) => e.type === 'feed' && e.detail !== 'Mamadeira').sort((a, b) => b.startTime - a.startTime)[0];
  if (last) ui.side = last.detail === 'Peito Esquerdo' ? 'Peito Direito' : 'Peito Esquerdo';
  bindUI();
  renderAll();
  setInterval(() => { renderHeader(); renderTimers(); }, 1000);
  cloud.init();
}
init();
