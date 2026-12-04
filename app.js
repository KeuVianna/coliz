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

function babyAgeLabel(birthStr, refStr) {
  if (!birthStr) return '';
  const birth = parseDate(birthStr), now = refStr ? parseDate(refStr) : new Date();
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
const SYNC_FIELDS = ['babies', 'activeBabyId', 'events', 'growth', 'health', 'waterByDate', 'activeFeeds', 'activeSleeps'];
const LEGACY_BABY_ID = 'baby-1';     // id fixo: dados antigos (local e nuvem) viram o MESMO bebê ao migrar

const newBaby = (o = {}) => ({
  id: o.id || uid(), name: 'Bebê', birthDate: dateStr(Date.now()), photo: null,
  sex: null, gestWeeks: 40, gestDays: 0, ...o,
});

const defaultState = () => ({
  babies: [newBaby({ id: LEGACY_BABY_ID, name: 'Liz', birthDate: offsetDateStr(-18), sex: 'F' })],
  activeBabyId: LEGACY_BABY_ID,
  events: [],          // cada evento tem babyId
  growth: [],          // medidas: { id, babyId, date, weightKg, lengthCm, headCm, note }
  health: [],          // alergias e doenças: { id, babyId, kind, name, date, endDate, severity, note }
  waterByDate: {},     // água da mamãe (não é por bebê)
  activeFeeds: {},     // mamada em andamento, por babyId
  activeSleeps: {},    // sono em andamento, por babyId
  updatedAt: 0,
});

// Aceita dados em qualquer versão (antiga com 1 bebê, nuvem, backup) e devolve o formato atual.
function normalizeData(p) {
  p = p || {};
  const out = {};
  let babies = Array.isArray(p.babies) ? p.babies.filter((b) => b && b.id).map((b) => newBaby(b)) : [];
  const legacy = !babies.length && (p.babyName !== undefined || p.babyBirthDate !== undefined);
  if (legacy) {
    babies = [newBaby({
      id: LEGACY_BABY_ID, name: p.babyName || 'Bebê', birthDate: p.babyBirthDate || dateStr(Date.now()),
      photo: p.babyPhoto || null,
    })];
  }
  if (!babies.length) babies = defaultState().babies;
  out.babies = babies;
  const first = babies[0].id;
  out.activeBabyId = babies.some((b) => b.id === p.activeBabyId) ? p.activeBabyId : first;
  const ids = new Set(babies.map((b) => b.id));
  const own = (arr) => (Array.isArray(arr) ? arr : [])
    .filter((x) => x && x.id).map((x) => (ids.has(x.babyId) ? x : { ...x, babyId: first }));
  out.events = own(p.events);
  out.growth = own(p.growth);
  out.health = own(p.health);
  out.waterByDate = p.waterByDate && typeof p.waterByDate === 'object' ? p.waterByDate : {};
  out.activeFeeds = { ...(p.activeFeeds || {}) };
  out.activeSleeps = { ...(p.activeSleeps || {}) };
  if (p.activeFeed) out.activeFeeds[first] = p.activeFeed;      // formato antigo
  if (p.activeSleep) out.activeSleeps[first] = p.activeSleep;
  return out;
}

function loadState() {
  const base = defaultState();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const p = JSON.parse(raw);
    const st = { ...base, ...normalizeData(p) };
    st.updatedAt = Number(p.updatedAt) || 0;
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

// ----- Bebê ativo e dados dele -----
const curBaby = () => state.babies.find((b) => b.id === state.activeBabyId) || state.babies[0];
const babyEvents = () => state.events.filter((e) => e.babyId === curBaby().id);
const babyGrowth = () => state.growth.filter((g) => g.babyId === curBaby().id);
const babyHealth = () => state.health.filter((h) => h.babyId === curBaby().id);
const curFeed = () => state.activeFeeds[curBaby().id] || null;
const curSleep = () => state.activeSleeps[curBaby().id] || null;
const setCurFeed = (v) => { if (v) state.activeFeeds[curBaby().id] = v; else delete state.activeFeeds[curBaby().id]; };
const setCurSleep = (v) => { if (v) state.activeSleeps[curBaby().id] = v; else delete state.activeSleeps[curBaby().id]; };
const babyName = (b = curBaby()) => b.name || 'Bebê';

const ui = {
  side: 'Peito Esquerdo',
  analysisDate: dateStr(Date.now()),
  reportDate: dateStr(Date.now()),
  gMetric: 'weight',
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
      const keep = state.activeBabyId;
      Object.assign(state, normalizeData(remote.data));
      if (state.babies.some((b) => b.id === keep)) state.activeBabyId = keep;   // cada aparelho mostra o bebê que escolheu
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
  const rd = normalizeData(remote.data || {});
  const remoteNewer = (remote.updatedAt || 0) > (state.updatedAt || 0);
  const union = (mine, theirs) => {
    const map = new Map();
    (remoteNewer ? [mine, theirs] : [theirs, mine]).forEach((arr) => arr.forEach((x) => { if (x && x.id) map.set(x.id, x); }));
    return [...map.values()];
  };
  const pristine = !state.updatedAt;          // aparelho novo (só o bebê de exemplo): usa os bebês da nuvem
  state.babies = pristine ? rd.babies : union(state.babies, rd.babies);
  if (pristine || !state.babies.some((b) => b.id === state.activeBabyId)) state.activeBabyId = rd.activeBabyId;
  state.events = union(state.events, rd.events).sort((a, b) => a.startTime - b.startTime);
  state.growth = union(state.growth, rd.growth);
  state.health = union(state.health, rd.health);
  const water = { ...rd.waterByDate };
  Object.entries(state.waterByDate || {}).forEach(([d, n]) => { water[d] = Math.max(water[d] || 0, n || 0); });
  state.waterByDate = water;
  if (remoteNewer) {
    state.activeFeeds = rd.activeFeeds;
    state.activeSleeps = rd.activeSleeps;
  }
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
  const evs = babyEvents().filter((ev) => ev.startTime >= s && ev.startTime < e).sort(byStart);
  const feeds = evs.filter((x) => x.type === 'feed');
  const diapers = evs.filter((x) => x.type === 'diaper');
  const sleeps = babyEvents().filter((x) => x.type === 'sleep' && x.endTime > s && x.startTime < e).sort(byStart);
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
  const b = curBaby();
  const initial = esc(babyName(b).trim().charAt(0).toUpperCase() || 'B');
  box.innerHTML = b.photo ? `<img src="${esc(b.photo)}" alt="Foto de ${esc(babyName(b))}" />` : initial;
}

function renderHeader() {
  const tz = (() => { try { const z = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; return z.split('/').pop().replace(/_/g, ' '); } catch (e) { return ''; } })();
  $('live-local-clock').textContent = `${fmtTime(Date.now())} • Horário local${tz ? ` (${tz})` : ''}`;
  $('header-baby-subtitle').textContent = `${babyName()} · ${babyAgeLabel(curBaby().birthDate)}`;

  // Última mamada
  const lastFeed = babyEvents().filter((e) => e.type === 'feed').sort((a, b) => b.startTime - a.startTime)[0];
  $('chip-last-feed').textContent = curFeed() ? 'Mamando agora 💛'
    : lastFeed ? fmtAgo(Date.now() - lastFeed.startTime) : '—';

  // Janela de sono: tempo dormindo ou acordado
  const lastSleep = babyEvents().filter((e) => e.type === 'sleep').sort((a, b) => b.endTime - a.endTime)[0];
  if (curSleep()) {
    $('chip-sleep-label').textContent = '🌙 Dormindo';
    $('chip-sleep-window').textContent = fmtDuration(Date.now() - curSleep().startTime);
  } else {
    $('chip-sleep-label').textContent = '☀️ Acordado';
    $('chip-sleep-window').textContent = lastSleep ? fmtDuration(Math.max(0, Date.now() - lastSleep.endTime)) : '—';
  }
}

function feedElapsed() {
  const f = curFeed();
  if (!f) return 0;
  return f.accumulatedMs + (f.isPaused ? 0 : Date.now() - f.lastResumeTime);
}

function renderFeedCard() {
  const active = curFeed();
  const side = active ? active.side : ui.side;

  document.querySelectorAll('.seg-btn').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.feedSide === side);
    b.disabled = !!active;
  });

  const breastFeeds = babyEvents().filter((e) => e.type === 'feed' && e.detail !== 'Mamadeira')
    .sort((a, b) => b.startTime - a.startTime);
  const last = breastFeeds[0];
  $('badge-last-left').hidden = !(last && last.detail === 'Peito Esquerdo');
  $('badge-last-right').hidden = !(last && last.detail === 'Peito Direito');

  const anyFeed = babyEvents().filter((e) => e.type === 'feed').sort((a, b) => b.startTime - a.startTime)[0];
  $('last-breast-indicator').textContent = anyFeed
    ? `Último: ${anyFeed.detail} · ${fmtTime(anyFeed.startTime)}` : 'Último: —';

  $('bottle-ml-wrapper').hidden = side !== 'Mamadeira';
}

function renderTimers() {
  // Mamada
  const f = curFeed();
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
  const s = curSleep();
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
  const age = babyAgeDays(curBaby().birthDate);
  const name = esc(curBaby().name || 'o bebê');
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
  const name = babyName();
  const lines = [
    `🦊 *Coliz — Relatório de ${name}*`,
    `📅 ${fmtDateBR(dStr)} · ${babyAgeLabel(curBaby().birthDate, dStr)}`,
    '',
    `🍼 Mamadas: ${st.feeds.length}${st.feeds.length ? ` (${fmtDuration(st.feedMs)} no total${st.avgInterval ? `, a cada ~${fmtDuration(st.avgInterval)}` : ''})` : ''}`,
  ];
  if (st.bottleMl) lines.push(`   Mamadeira: ${st.bottleMl} ml`);
  lines.push(`🌙 Sono: ${fmtDuration(st.sleepMs)} em ${st.sleeps.length} ${st.sleeps.length === 1 ? 'período' : 'períodos'}`);
  lines.push(`🧷 Fraldas: ${st.diapers.length} (${st.xixi} xixi · ${st.coco} cocô · ${st.mista} mista)`);
  growthSummaryText().forEach((l) => lines.push(l));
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
        <h3>${esc(babyName())}</h3>
        <span class="muted">${fmtDateBR(dStr)} · ${esc(babyAgeLabel(curBaby().birthDate, dStr))}</span>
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
  if (!$(`tab-${prefs.tab}`)) prefs.tab = 'today';
  ['today', 'analysis', 'growth', 'report'].forEach((t) => { $(`tab-${t}`).hidden = prefs.tab !== t; });
  document.querySelectorAll('.nav-btn').forEach((b) => {
    const on = b.dataset.tab === prefs.tab;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-current', on ? 'page' : 'false');
  });
}

function renderAll() {
  renderBabySwitcher(); renderAvatar(); renderHeader(); renderCloudBadge(); renderFeedCard(); renderTimers();
  renderToday(); renderAnalysis(); renderReport(); renderGrowth(); renderTabs();
}

// ==========================================================
// AÇÕES
// ==========================================================
function startFeed() {
  if (curFeed()) return;
  const now = Date.now();
  setCurFeed({ startTime: now, side: ui.side, isPaused: false, accumulatedMs: 0, lastResumeTime: now });
  save(); renderAll();
}

function togglePauseFeed() {
  const f = curFeed();
  if (!f) return;
  const now = Date.now();
  if (f.isPaused) { f.isPaused = false; f.lastResumeTime = now; }
  else { f.accumulatedMs += now - f.lastResumeTime; f.isPaused = true; }
  save(); renderTimers();
}

function finishFeed() {
  const f = curFeed();
  if (!f) return;
  const elapsed = feedElapsed();
  const ml = f.side === 'Mamadeira' ? (parseInt($('input-bottle-ml').value, 10) || null) : null;
  state.events.push({ id: uid(), babyId: curBaby().id, type: 'feed', startTime: f.startTime, endTime: Date.now(), durMs: elapsed, detail: f.side, ml });
  setCurFeed(null);
  $('input-bottle-ml').value = '';
  save(); renderAll();
  toast(`Mamada de ${fmtDuration(elapsed)} registrada 💛`);
}

function toggleSleep() {
  if (curSleep()) {
    const s = curSleep(), now = Date.now();
    state.events.push({ id: uid(), babyId: curBaby().id, type: 'sleep', startTime: s.startTime, endTime: now, detail: 'Sono' });
    setCurSleep(null);
    toast(`Acordou! Dormiu ${fmtDuration(now - s.startTime)} 🌙`);
  } else {
    setCurSleep({ startTime: Date.now() });
    toast('Boa soneca! Sono iniciado 🌙');
  }
  save(); renderAll();
}

function quickDiaper(type, btn) {
  const now = Date.now();
  state.events.push({ id: uid(), babyId: curBaby().id, type: 'diaper', startTime: now, endTime: now, detail: type });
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
      id: uid(), babyId: curBaby().id, type: 'feed', startTime: startTs, endTime: startTs + dur * 60000, durMs: dur * 60000,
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
    state.events.push({ id: uid(), babyId: curBaby().id, type: 'sleep', startTime: startTs, endTime: endTs, detail: 'Sono' });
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
    state.events.push({ id: uid(), babyId: curBaby().id, type: 'diaper', startTime: ts, endTime: ts, detail: $('md-type').value });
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
    state.events.push({ id: uid(), babyId: curBaby().id, type: 'extra', startTime: ts, endTime: ts, detail: kind, note });
    save(); closeModal(); renderAll(); toast(`${kind} registrado!`);
  };
  $('ex-note').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('ex-save').click(); });
}

function openAdjustStartModal(kind) {
  const obj = kind === 'feed' ? curFeed() : curSleep();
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
      const f = curFeed();
      f.accumulatedMs = Math.max(0, f.accumulatedMs + (f.startTime - ts));
      f.startTime = ts;
    } else {
      curSleep().startTime = ts;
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
// BEBÊS: idades, referência da OMS, histórico de crescimento, alergias e doenças
// ==========================================================
const WHO = window.COLIZ_WHO || null;
const METRICS = {
  weight: { key: 'weightKg', who: 'wfa', label: 'Peso', icon: '⚖️', unit: 'kg' },
  length: { key: 'lengthCm', who: 'len', label: 'Comprimento', icon: '📏', unit: 'cm' },
  head: { key: 'headCm', who: 'hc', label: 'Perímetro cefálico', icon: '🧠', unit: 'cm' },
};
const fmtNum = (n, dec = 2) => n.toLocaleString('pt-BR', { maximumFractionDigits: dec });
const fmtSigned = (n, dec = 2) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmtNum(Math.abs(n), dec)}`;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const parseNum = (s) => {
  const t = String(s ?? '').trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};
// "3,2" ou "3.2" = kg; "3200" = gramas
const parseWeightKg = (s) => { const n = parseNum(s); return n !== null && n > 30 ? n / 1000 : n; };

// ----- Idades -----
const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / DAY_MS);
const ageDaysAt = (b, dStr) => daysBetween(b.birthDate, dStr);
const gestAtBirth = (b) => (b.gestWeeks ?? 40) * 7 + (b.gestDays || 0);        // em dias
const isPreterm = (b) => gestAtBirth(b) < 37 * 7;
const gestAt = (b, dStr) => { const a = ageDaysAt(b, dStr); return a < 0 ? 280 + a : gestAtBirth(b) + a; };
const correctedDays = (b, dStr) => ageDaysAt(b, dStr) - (isPreterm(b) ? 280 - gestAtBirth(b) : 0);
const refAgeDays = (b, dStr) => (isPreterm(b) ? correctedDays(b, dStr) : ageDaysAt(b, dStr));
const fmtGest = (d) => `${Math.floor(d / 7)} sem${d % 7 ? ` + ${d % 7} d` : ''}`;
function fmtAgeDays(d) {
  if (d < 0) return '—';
  if (d < 31) return plural(d, 'dia', 'dias');
  const mo = Math.floor(d / 30.4375), rest = Math.floor(d - mo * 30.4375);
  const base = mo >= 24 ? `${Math.floor(mo / 12)} anos${mo % 12 ? ` e ${plural(mo % 12, 'mês', 'meses')}` : ''}` : plural(mo, 'mês', 'meses');
  return mo >= 24 ? base : `${base}${rest ? ` e ${plural(rest, 'dia', 'dias')}` : ''}`;
}
function termLabel(gDays) {
  const w = Math.floor(gDays / 7);
  if (w < 28) return 'prematuro extremo';
  if (w < 32) return 'muito prematuro';
  if (w < 34) return 'prematuro moderado';
  if (w < 37) return 'prematuro tardio';
  return w < 42 ? 'nasceu a termo' : 'pós-termo';
}
function ageLabelAt(b, dStr) {
  const chrono = babyAgeLabel(b.birthDate, dStr);
  if (isPreterm(b)) {
    const c = correctedDays(b, dStr);
    if (c >= 0 && c <= 731) return `${chrono} (corrigida: ${fmtAgeDays(c)})`;
  }
  return chrono;
}

// ----- Referência OMS (parâmetros LMS) -----
function lmsAt(sex, metric, ageDays) {
  if (!WHO || !WHO[sex]) return null;
  const pts = WHO[sex][METRICS[metric].who];
  if (!pts || ageDays < 0 || ageDays > pts[pts.length - 1][0]) return null;
  let i = 1;
  while (i < pts.length - 1 && pts[i][0] < ageDays) i++;
  const [d0, L0, M0, S0] = pts[i - 1], [d1, L1, M1, S1] = pts[i];
  const t = d1 === d0 ? 0 : (ageDays - d0) / (d1 - d0);
  return { L: L0 + (L1 - L0) * t, M: M0 + (M1 - M0) * t, S: S0 + (S1 - S0) * t };
}
const zScore = (x, { L, M, S }) => (L === 0 ? Math.log(x / M) / S : (Math.pow(x / M, L) - 1) / (L * S));
const valueAtZ = (z, { L, M, S }) => (L === 0 ? M * Math.exp(S * z) : M * Math.pow(1 + L * S * z, 1 / L));
function normCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const p = 0.3989423 * Math.exp(-z * z / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}
const Z_LINES = [-1.881, -1.036, 0, 1.036, 1.881];   // percentis 3, 15, 50, 85, 97

function classify(pct) {
  if (pct < 3) return { key: 'low2', label: 'Bem abaixo da média', tone: 'alert' };
  if (pct < 15) return { key: 'low', label: 'Abaixo da média', tone: 'warn' };
  if (pct <= 85) return { key: 'mid', label: 'Na média', tone: 'ok' };
  if (pct <= 97) return { key: 'high', label: 'Acima da média', tone: 'warn' };
  return { key: 'high2', label: 'Bem acima da média', tone: 'alert' };
}
const fmtPct = (p) => (p < 1 ? '<1' : p > 99 ? '>99' : String(Math.round(p)));

// Avalia uma medida contra a OMS (usa idade corrigida para prematuros)
function assess(b, metric, value, dStr) {
  if (!b.sex) return { reason: 'sex' };
  const age = refAgeDays(b, dStr);
  if (age < 0) return { reason: 'preterm' };
  const lms = lmsAt(b.sex, metric, age);
  if (!lms) return { reason: 'range' };
  const z = zScore(value, lms), pct = normCdf(z) * 100;
  return { z, pct, cls: classify(pct), age, median: lms.M };
}
const REASON_TXT = {
  sex: 'Toque em “Editar bebê” e informe o sexo para comparar com a referência da OMS.',
  preterm: 'Ainda antes das 40 semanas corrigidas: a OMS não cobre essa fase (o ideal é a curva de prematuros, que o pediatra usa).',
  range: 'A referência embutida cobre de 0 a 24 meses.',
};

// ----- Séries e histórico -----
const sortRecs = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.at || 0) - (b.at || 0));
const growthSeries = (b, mKey) => state.growth.filter((g) => g.babyId === b.id && g[METRICS[mKey].key] != null).sort(sortRecs);

// Ritmos típicos aproximados (para explicar variações): peso em g/dia; comprimento e cabeça em cm/mês
const TYPICAL = {
  weight: (a) => (a < 91 ? [15, 40] : a < 182 ? [10, 25] : a < 365 ? [5, 15] : [3, 10]),
  length: (a) => (a < 91 ? [2, 5] : a < 182 ? [1.2, 3] : a < 365 ? [0.6, 2] : [0.4, 1.5]),
  head: (a) => (a < 91 ? [1, 3] : a < 182 ? [0.5, 1.5] : a < 365 ? [0.2, 1] : [0.1, 0.5]),
};

function overlappingHealth(b, from, to) {
  return state.health.filter((h) => h.babyId === b.id && h.date <= to && (h.endDate || '9999-12-31') >= from);
}

// Compara duas medidas da mesma grandeza e sugere o que pode explicar a diferença, conforme a idade
function compareEntries(b, mKey, prev, cur) {
  const m = METRICS[mKey];
  const dv = cur[m.key] - prev[m.key];
  const days = daysBetween(prev.date, cur.date);
  const age = Math.max(0, ageDaysAt(b, cur.date));
  const ref = Math.max(0, refAgeDays(b, cur.date));
  const pct = (dv / prev[m.key]) * 100;
  const flat = Math.abs(dv) < (mKey === 'weight' ? 0.0005 : 0.05);
  const notes = [];
  let alert = false;
  const rate = mKey === 'weight' ? (dv * 1000) / Math.max(days, 1) : (dv / Math.max(days, 1)) * 30.4375;
  const [lo, hi] = TYPICAL[mKey](ref);
  const rateTxt = mKey === 'weight' ? `${fmtNum(Math.abs(rate), 0)} g/dia` : `${fmtNum(Math.abs(rate), 1)} cm/mês`;
  const rangeTxt = mKey === 'weight' ? `${lo}–${hi} g/dia` : `${lo}–${hi} cm/mês`;
  const ill = overlappingHealth(b, prev.date, cur.date);
  const illTxt = ill.length ? ` Você registrou ${ill.map((h) => `${h.name} (${h.kind === 'allergy' ? 'alergia' : 'doença'})`).join(', ')} nesse período, o que pode ter influenciado.` : '';

  if (days === 0 && !flat) {
    notes.push('As duas medidas são do mesmo dia: pequenas diferenças costumam vir do equipamento, da roupa/fralda, da posição do bebê e do horário (antes ou depois de mamar).');
  } else if (mKey === 'weight') {
    if (flat) {
      if (days >= 14 && age < 183) { notes.push(`Sem ganho de peso em ${plural(days, 'dia', 'dias')} é pouco comum nessa idade; vale conferir a pesagem e conversar com o pediatra.${illTxt}`); alert = true; }
      else notes.push('Peso praticamente igual ao da medida anterior.');
    } else if (dv < 0) {
      const loss = -pct;
      if (age <= 14) {
        if (loss <= 10) notes.push(`Nos primeiros dias de vida é esperado perder até cerca de 7–10% do peso de nascimento e voltar a ganhar até os ~14 dias. A queda de ${fmtNum(loss, 1)}% está dentro do esperado para ${fmtAgeDays(age)} de vida.`);
        else { notes.push(`A queda de ${fmtNum(loss, 1)}% passou de 10% nessa fase. Vale falar com o pediatra logo, para avaliar a pega, o volume de leite e a hidratação.`); alert = true; }
      } else {
        notes.push('Depois das primeiras duas semanas o peso normalmente só sobe. Perdas podem vir de mamadas insuficientes ou pega difícil, febre, vômitos ou diarreia, calor e desidratação — ou de diferença entre balanças.');
        if (loss >= 5) { notes.push(`Uma queda de ${fmtNum(loss, 1)}% merece conversa com o pediatra.`); alert = true; }
        else if (loss < 1.5 && days <= 3) notes.push('A diferença é pequena e o intervalo é curto: pode ser só variação da balança ou do horário da pesagem.');
      }
      if (ill.length) notes.push(illTxt.trim());
    } else if (days < 7) {
      notes.push(`Intervalo curto (${plural(days, 'dia', 'dias')}): diferenças pequenas são normais por causa da balança e do horário das mamadas.`);
    } else {
      const r = Math.abs(rate);
      if (r > hi) notes.push(`Ganhou ~${rateTxt}, acima do ritmo típico para a idade (≈ ${rangeTxt}). Pode ser recuperação depois de uma perda ou doença, um estirão de crescimento ou balança diferente. Se o ritmo continuar alto, o pediatra avalia.`);
      else if (r < lo) { notes.push(`Ganhou ~${rateTxt}, abaixo do ritmo típico para a idade (≈ ${rangeTxt}). Pode ser fase de menos mamadas, doença recente, mudança de rotina ou da alimentação, ou balança diferente. Se persistir por semanas, converse com o pediatra.${illTxt}`); if (r < lo / 2) alert = true; }
      else notes.push(`Ganhou ~${rateTxt}, dentro do ritmo típico para a idade (≈ ${rangeTxt}).`);
    }
  } else if (dv < 0 && Math.abs(dv) >= 0.4) {
    notes.push(mKey === 'length'
      ? 'O comprimento não diminui de verdade: a diferença quase sempre vem da medição (o bebê encolhe as pernas, a posição e a régua variam, e quem mede também). Se possível, meça de novo com o bebê esticado e com duas pessoas, ou peça ao pediatra.'
      : 'O perímetro cefálico não diminui de verdade: a diferença vem da forma de medir (posição da fita, cabelo, quem mede). Repita a medida ou peça ao pediatra.');
  } else if (flat || Math.abs(dv) < 0.4) {
    notes.push('Diferença pequena, dentro da margem de erro de medição (cerca de 0,5 cm).');
  } else if (days < 14) {
    notes.push(`Intervalo curto (${plural(days, 'dia', 'dias')}): a medição tem margem de erro de ~0,5–1 cm, então variações assim podem ser só da medição.`);
  } else {
    const r = rate;
    if (r > hi) { notes.push(`Cresceu ~${rateTxt}, acima do ritmo típico (≈ ${rangeTxt}). Pode ser estirão de crescimento ou diferença de medição${mKey === 'head' ? '; se o perímetro continuar aumentando rápido, converse com o pediatra' : ''}.`); if (mKey === 'head' && r > hi * 1.5) alert = true; }
    else if (r < lo) notes.push(`Cresceu ~${rateTxt}, abaixo do ritmo típico (≈ ${rangeTxt}). Pode ser variação da medição ou fase mais lenta; se persistir nas próximas medidas, converse com o pediatra.`);
    else notes.push(`Cresceu ~${rateTxt}, dentro do ritmo típico (≈ ${rangeTxt}).`);
  }

  // mudança de faixa na referência
  const a0 = assess(b, mKey, prev[m.key], prev.date), a1 = assess(b, mKey, cur[m.key], cur.date);
  if (a0.cls && a1.cls && days >= 14) {
    if (a0.cls.key !== a1.cls.key) notes.push(`Em relação à referência da OMS, passou de “${a0.cls.label.toLowerCase()}” para “${a1.cls.label.toLowerCase()}”.`);
    if (Math.abs(a1.z - a0.z) >= 1) { notes.push('Mudança grande de percentil entre as duas medidas: vale levar essa curva ao pediatra.'); alert = true; }
  }
  return { dv, days, pct, flat, notes, alert };
}

function deltaText(mKey, c) {
  if (c.flat) return 'igual';
  const m = METRICS[mKey];
  const big = mKey === 'weight' && Math.abs(c.dv) < 1;
  const v = big ? `${fmtSigned(c.dv * 1000, 0)} g` : `${fmtSigned(c.dv, mKey === 'weight' ? 2 : 1)} ${m.unit}`;
  return `${v} (${fmtSigned(c.pct, 1)}%)`;
}
const spanText = (days) => (days === 0 ? 'no mesmo dia' : `em ${fmtAgeDays(days)}`);

function fmtMetricValue(mKey, v) {
  return mKey === 'weight' ? `${fmtNum(v, 3)} kg` : `${fmtNum(v, 1)} cm`;
}

// ----- Gráfico -----
function niceStep(range, target = 5) {
  const raw = range / target, pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / pow;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * pow;
}
function buildGrowthChart(b, mKey) {
  const m = METRICS[mKey];
  if (!b.sex || !WHO) return `<div class="empty">${REASON_TXT.sex}</div>`;
  const today = dateStr(Date.now());
  const pts = growthSeries(b, mKey).map((g) => ({ age: refAgeDays(b, g.date), v: g[m.key], date: g.date }))
    .filter((p) => p.age >= 0 && p.age <= 731);
  if (!pts.length) return `<div class="empty">Nenhuma medida de ${m.label.toLowerCase()} dentro de 0–24 meses ainda. Toque em “Medidas” para começar.</div>`;
  const nowAge = refAgeDays(b, today);
  const xMax = Math.min(731, Math.max(120, Math.ceil((Math.max(...pts.map((p) => p.age), nowAge > 0 ? nowAge : 0) + 30) / 30) * 30));
  const steps = 48, curves = Z_LINES.map(() => []);
  for (let i = 0; i <= steps; i++) {
    const age = (xMax * i) / steps, lms = lmsAt(b.sex, mKey, Math.min(age, 731));
    Z_LINES.forEach((z, k) => curves[k].push([age, valueAtZ(z, lms)]));
  }
  let yMin = Math.min(...curves[0].map((p) => p[1]), ...pts.map((p) => p.v));
  let yMax = Math.max(...curves[4].map((p) => p[1]), ...pts.map((p) => p.v));
  const step = niceStep(yMax - yMin);
  yMin = Math.floor(yMin / step) * step; yMax = Math.ceil(yMax / step) * step;
  const W = 480, H = 240, ml = 38, mr = 10, mt = 14, mb = 28;
  const X = (a) => ml + (a / xMax) * (W - ml - mr);
  const Y = (v) => mt + (1 - (v - yMin) / (yMax - yMin)) * (H - mt - mb);
  const path = (arr) => arr.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('');
  const band = (a, c) => `${path(a)}${[...c].reverse().map((p) => `L${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('')}Z`;
  let g = '';
  for (let v = yMin; v <= yMax + 1e-9; v += step) {
    g += `<line class="gc-grid" x1="${ml}" x2="${W - mr}" y1="${Y(v)}" y2="${Y(v)}"/><text class="gc-label" x="${ml - 5}" y="${Y(v) + 3.5}" text-anchor="end">${fmtNum(v, 1)}</text>`;
  }
  const mStep = xMax <= 150 ? 1 : xMax <= 370 ? 3 : 6;
  for (let mo = 0; mo * 30.4375 <= xMax + 1; mo += mStep) {
    g += `<text class="gc-label" x="${X(mo * 30.4375)}" y="${H - 9}" text-anchor="middle">${mo}</text>`;
  }
  g += `<text class="gc-label" x="${W - mr}" y="${H - 1}" text-anchor="end">idade em meses${isPreterm(b) ? ' (corrigida)' : ''}</text>`;
  g += `<text class="gc-label" x="${ml - 5}" y="9" text-anchor="end">${m.unit}</text>`;
  g += `<path class="gc-band-out" d="${band(curves[0], curves[4])}"/><path class="gc-band-in" d="${band(curves[1], curves[3])}"/>`;
  g += `<path class="gc-med" d="${path(curves[2])}"/>`;
  g += `<path class="gc-line" d="${path(pts.map((p) => [p.age, p.v]))}"/>`;
  pts.forEach((p, i) => {
    g += `<circle class="gc-dot${i === pts.length - 1 ? ' last' : ''}" cx="${X(p.age)}" cy="${Y(p.v)}" r="${i === pts.length - 1 ? 6 : 4.5}"><title>${fmtDateBR(p.date)} · ${fmtMetricValue(mKey, p.v)}</title></circle>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Curva de ${m.label.toLowerCase()} comparada à referência da OMS">${g}</svg>`;
}

// ----- Telas da aba Crescimento -----
function renderBabySwitcher() {
  const el = $('baby-switcher');
  const many = state.babies.length > 1;
  el.innerHTML = state.babies.map((b, i) => `
      <button class="baby-tab${b.id === state.activeBabyId ? ' is-active' : ''}" data-baby="${esc(b.id)}" aria-pressed="${b.id === state.activeBabyId}">
        ${many ? `<span class="baby-ord">${i + 1}º</span>` : ''}${esc(babyName(b))}
      </button>`).join('')
    + `<button class="baby-tab add" id="btn-add-baby" aria-label="Adicionar bebê">+ ${many ? 'Bebê' : 'Gêmeos / outro bebê'}</button>`;
  el.querySelectorAll('[data-baby]').forEach((btn) => { btn.onclick = () => switchBaby(btn.dataset.baby); });
  $('btn-add-baby').onclick = () => openBabyModal(null);
}

function switchBaby(id) {
  if (id === state.activeBabyId || !state.babies.some((b) => b.id === id)) return;
  state.activeBabyId = id;
  persistLocal();                                  // só neste aparelho: não precisa ir para a nuvem
  const last = babyEvents().filter((e) => e.type === 'feed' && e.detail !== 'Mamadeira').sort((a, b) => b.startTime - a.startTime)[0];
  if (last) ui.side = last.detail === 'Peito Esquerdo' ? 'Peito Direito' : 'Peito Esquerdo';
  renderAll();
  toast(`Mostrando ${babyName()} 💛`);
}

function ageCardHtml(b) {
  const today = dateStr(Date.now());
  const age = ageDaysAt(b, today);
  const stat = (label, val, sub) => `<div class="stat"><span class="stat-label">${label}</span><strong>${esc(val)}</strong><span class="muted">${esc(sub)}</span></div>`;
  if (age < 0) {
    return [
      stat('🤰 Idade gestacional', fmtGest(280 + age), 'considerando 40 semanas'),
      stat('📅 Data prevista', fmtDateBR(b.birthDate), `faltam ${plural(-age, 'dia', 'dias')}`),
    ].join('');
  }
  const pre = isPreterm(b);
  const gToday = gestAt(b, today);
  const corr = correctedDays(b, today);
  return [
    stat('🎂 Idade', babyAgeLabel(b.birthDate), `nasceu em ${fmtDateBR(b.birthDate)}`),
    stat('🤰 Ao nascer', fmtGest(gestAtBirth(b)), termLabel(gestAtBirth(b))),
    (pre ? corr <= 365 : gToday <= 44 * 7)
      ? stat('📆 Idade gestacional hoje', fmtGest(gToday), 'gestação + dias de vida')
      : stat('📆 Semanas de vida', String(Math.floor(age / 7)), `${plural(age, 'dia', 'dias')} de vida`),
    pre
      ? stat('🌱 Idade corrigida', corr >= 0 ? fmtAgeDays(corr) : `faltam ${fmtAgeDays(-corr)}`, corr >= 0 ? 'usada nas curvas da OMS' : 'para completar 40 semanas')
      : stat('🗓️ Dias de vida', String(age), 'desde o nascimento'),
  ].join('');
}

function gaugeHtml(z) {
  const w = [1.119, 0.845, 2.072, 0.845, 1.119];
  const pos = ((Math.max(-3, Math.min(3, z)) + 3) / 6) * 100;
  return `<div class="gauge" aria-hidden="true">${w.map((f, i) => `<i class="g${i}" style="flex:${f}"></i>`).join('')}<b class="gauge-pin" style="left:${pos}%"></b></div>
    <div class="gauge-scale" aria-hidden="true"><span>abaixo</span><span>na média</span><span>acima</span></div>`;
}

function assessCardHtml(b) {
  const rows = Object.keys(METRICS).map((k) => {
    const m = METRICS[k], last = growthSeries(b, k).pop();
    if (!last) return `<div class="assess"><div class="assess-top"><span>${m.icon} ${m.label}</span><strong class="muted">sem medida</strong></div></div>`;
    const v = last[m.key], a = assess(b, k, v, last.date);
    const when = `medido em ${fmtDateBR(last.date)} · ${ageLabelAt(b, last.date)}`;
    if (!a.cls) {
      return `<div class="assess"><div class="assess-top"><span>${m.icon} ${m.label}</span><strong>${fmtMetricValue(k, v)}</strong></div>
        <div class="muted">${esc(when)}</div><div class="assess-note">${REASON_TXT[a.reason]}</div></div>`;
    }
    return `<div class="assess">
      <div class="assess-top"><span>${m.icon} ${m.label}</span><strong>${fmtMetricValue(k, v)}</strong></div>
      <div class="muted">${esc(when)}</div>
      ${gaugeHtml(a.z)}
      <div class="verdict tone-${a.cls.tone}"><b>${a.cls.label}</b> para a idade · percentil ${fmtPct(a.pct)} · mediana ${fmtMetricValue(k, a.median)}</div>
    </div>`;
  }).join('');
  const act = babyHealth().filter((h) => !h.endDate);
  const aller = act.filter((h) => h.kind === 'allergy').length, ills = act.filter((h) => h.kind === 'illness').length;
  return `${rows}
    <div class="assess-foot">
      <span>🤧 ${plural(aller, 'alergia ativa', 'alergias ativas')} · 🤒 ${plural(ills, 'doença em andamento', 'doenças em andamento')}</span>
      <span class="muted">Alergias e doenças não têm “média”: o app mostra o que está ativo e desde quando.</span>
    </div>
    <p class="disclaimer">Referência: padrões de crescimento da OMS (0–24 meses${b.sex ? '' : '; informe o sexo no perfil'}). “Na média” = percentis 15 a 85. Prematuros usam a idade corrigida. Isto é um apoio e não substitui a avaliação do pediatra.</p>`;
}

function healthCardHtml(b) {
  const list = babyHealth().sort((x, y) => (x.endDate ? 1 : 0) - (y.endDate ? 1 : 0) || (x.date < y.date ? 1 : -1));
  if (!list.length) return '<div class="empty">Nenhuma alergia ou doença registrada. Toque em “Alergia” ou “Doença” acima para anotar 🧡</div>';
  const today = dateStr(Date.now());
  return list.map((h) => {
    const isA = h.kind === 'allergy';
    const dur = daysBetween(h.date, h.endDate || today);
    const status = h.endDate ? `resolvida em ${fmtDateBR(h.endDate)} (${fmtAgeDays(dur) === '—' ? '0 dias' : fmtAgeDays(dur)})` : `em andamento há ${dur <= 0 ? 'menos de 1 dia' : fmtAgeDays(dur)}`;
    return `<div class="item health ${h.endDate ? 'done' : ''}">
      <div class="item-main">
        <span class="item-emoji">${isA ? '🤧' : '🤒'}</span>
        <div style="min-width:0">
          <div class="item-title">${esc(h.name)} ${h.severity ? `<span class="tag">${esc(h.severity)}</span>` : ''}</div>
          <div class="item-sub">${isA ? 'Alergia' : 'Doença'} · desde ${fmtDateBR(h.date)} · bebê com ${esc(ageLabelAt(b, h.date))}</div>
          <div class="item-sub">${esc(status)}</div>
          ${h.note ? `<div class="tl-note">${esc(h.note)}</div>` : ''}
          ${h.endDate ? '' : `<button class="link-btn" data-h-resolve="${esc(h.id)}">Marcar como resolvido</button>`}
        </div>
      </div>
      <div class="item-actions"><button class="mini-btn del" data-h-del="${esc(h.id)}" aria-label="Excluir registro">${ICON.trash}</button></div>
    </div>`;
  }).join('');
}

function historyCardHtml(b) {
  const recs = state.growth.filter((g) => g.babyId === b.id).sort(sortRecs);
  if (!recs.length) return '<div class="empty">Nenhuma medida ainda. Toque em “Medidas” para registrar peso, comprimento ou perímetro cefálico. Cada nova medida entra no histórico sem apagar as anteriores 🧡</div>';
  const prevOf = {};   // última medida de cada grandeza, em ordem cronológica
  const items = recs.map((g) => {
    const rows = Object.keys(METRICS).filter((k) => g[METRICS[k].key] != null).map((k) => {
      const m = METRICS[k], v = g[m.key], prev = prevOf[k];
      const a = assess(b, k, v, g.date);
      const c = prev ? compareEntries(b, k, prev, g) : null;
      prevOf[k] = g;
      return { k, m, v, a, c, prev };
    });
    return { g, rows };
  });
  const newestId = items[items.length - 1].g.id;
  return items.reverse().map(({ g, rows }) => {
    const notes = rows.filter((r) => r.c && r.c.notes.length);
    const alert = rows.some((r) => r.c && r.c.alert);
    return `<div class="hist${alert ? ' has-alert' : ''}">
      <div class="hist-head">
        <div><b>${fmtDateBR(g.date)}</b>${g.birth ? ' <span class="tag">ao nascer</span>' : ''}<div class="muted">${esc(ageLabelAt(b, g.date))}</div></div>
        <button class="mini-btn del" data-g-del="${esc(g.id)}" aria-label="Excluir medida">${ICON.trash}</button>
      </div>
      ${rows.map(({ k, m, v, a, c, prev }) => `
        <div class="hist-row">
          <span class="hist-name">${m.icon} ${m.label}</span>
          <strong>${fmtMetricValue(k, v)}</strong>
          ${c ? `<span class="delta ${c.flat ? 'flat' : c.dv > 0 ? 'up' : 'down'}">${c.flat ? '＝' : c.dv > 0 ? '▲' : '▼'} ${deltaText(k, c)}</span>
                 <span class="muted hist-vs">vs ${fmtDateBR(prev.date)} · ${spanText(c.days)}</span>`
              : '<span class="muted hist-vs">primeira medida</span>'}
          ${a.cls ? `<span class="tag tone-${a.cls.tone}">${a.cls.label} · P${fmtPct(a.pct)}</span>` : ''}
        </div>`).join('')}
      ${g.note ? `<div class="tl-note">📝 ${esc(g.note)}</div>` : ''}
      ${notes.length ? `<details class="why" ${g.id === newestId ? 'open' : ''}>
        <summary>💡 O que pode explicar a diferença</summary>
        ${notes.map(({ m, c }) => `<p><b>${m.label}:</b> ${c.notes.map(esc).join(' ')}</p>`).join('')}
      </details>` : ''}
    </div>`;
  }).join('');
}

function renderGrowth() {
  const b = curBaby();
  if (!METRICS[ui.gMetric]) ui.gMetric = 'weight';
  $('growth-root').innerHTML = `
    <div class="section-head"><h2>Crescimento de ${esc(babyName(b))}</h2>
      <button id="btn-edit-baby" class="pill-btn fox">Editar bebê</button></div>

    <div class="stat-grid">${ageCardHtml(b)}</div>

    <article class="card">
      <h3 class="card-heading">Como está em relação à média</h3>
      ${assessCardHtml(b)}
    </article>

    <article class="card">
      <h3 class="card-heading">Adicionar atualização</h3>
      <div class="grid-3">
        <button class="tile" id="btn-add-measure"><span class="tile-emoji">📏</span><span class="tile-name">Medidas</span><span class="tile-count">peso · tamanho</span></button>
        <button class="tile" id="btn-add-allergy"><span class="tile-emoji">🤧</span><span class="tile-name">Alergia</span><span class="tile-count">nova</span></button>
        <button class="tile" id="btn-add-illness"><span class="tile-emoji">🤒</span><span class="tile-name">Doença</span><span class="tile-count">nova</span></button>
      </div>
      <p class="muted" style="margin-top:10px">Cada registro entra no histórico, sem apagar os anteriores.</p>
    </article>

    <article class="card">
      <h3 class="card-heading">Curva de crescimento</h3>
      <div class="seg" role="group" aria-label="Medida do gráfico">
        ${Object.entries(METRICS).map(([k, m]) => `<button class="seg-btn${ui.gMetric === k ? ' is-active' : ''}" data-gmetric="${k}">${m.label.replace('Perímetro cefálico', 'Cabeça')}</button>`).join('')}
      </div>
      <div class="growth-chart">${buildGrowthChart(b, ui.gMetric)}</div>
      <div class="legend gc-legend"><span><i class="dot gc-l-out"></i>P3–P97</span><span><i class="dot gc-l-in"></i>P15–P85 (na média)</span><span><i class="dot gc-l-line"></i>${esc(babyName(b))}</span></div>
    </article>

    <article class="card">
      <h3 class="card-heading">Alergias e doenças</h3>
      <div class="list">${healthCardHtml(b)}</div>
    </article>

    <article class="card">
      <h3 class="card-heading">Histórico de medidas</h3>
      ${historyCardHtml(b)}
      <p class="disclaimer">As explicações são hipóteses gerais baseadas na idade do bebê e não substituem a avaliação do pediatra.</p>
    </article>`;

  const root = $('growth-root');
  $('btn-edit-baby').onclick = () => openBabyModal(b.id);
  $('btn-add-measure').onclick = openMeasureModal;
  $('btn-add-allergy').onclick = () => openHealthModal('allergy');
  $('btn-add-illness').onclick = () => openHealthModal('illness');
  root.querySelectorAll('[data-gmetric]').forEach((x) => { x.onclick = () => { ui.gMetric = x.dataset.gmetric; renderGrowth(); }; });
  root.querySelectorAll('[data-g-del]').forEach((x) => { x.onclick = () => confirmDeleteGrowth(x.dataset.gDel); });
  root.querySelectorAll('[data-h-del]').forEach((x) => { x.onclick = () => confirmDeleteHealth(x.dataset.hDel); });
  root.querySelectorAll('[data-h-resolve]').forEach((x) => { x.onclick = () => openResolveModal(x.dataset.hResolve); });
}

// ----- Modais: medidas, alergia/doença -----
function confirmModal(title, lead, label, onYes) {
  openModal(`<h3>${title}</h3><p class="lead">${lead}</p>${modalButtons('cf-yes', label, 'danger')}`);
  $('btn-cancel-modal').onclick = closeModal;
  $('cf-yes').onclick = () => { onYes(); closeModal(); };
}

function openMeasureModal() {
  const b = curBaby(), today = dateStr(Date.now());
  const born = ageDaysAt(b, today) >= 0;
  openModal(`
    <h3>📏 Novas medidas de ${esc(babyName(b))}</h3>
    <p class="lead">Preencha o que mediu. A medida entra no histórico e as anteriores continuam salvas.</p>
    <div class="fields">
      ${field('Data da medida', `<input id="gm-date" type="date" value="${today}" ${born ? `min="${esc(b.birthDate)}"` : ''} max="${today}">`)}
      ${field('Peso (kg)', `<input id="gm-weight" type="text" inputmode="decimal" placeholder="ex.: 3,2  (ou 3200 em gramas)" autocomplete="off">`)}
      <div class="two">
        ${field('Comprimento (cm)', `<input id="gm-length" type="text" inputmode="decimal" placeholder="ex.: 50" autocomplete="off">`)}
        ${field('Perímetro cefálico (cm)', `<input id="gm-head" type="text" inputmode="decimal" placeholder="opcional" autocomplete="off">`)}
      </div>
      ${field('O que aconteceu? (opcional)', `<input id="gm-note" type="text" maxlength="200" placeholder="ex.: consulta de rotina, após resfriado…" autocomplete="off">`)}
    </div>
    ${modalButtons('gm-save', 'Salvar medidas')}`);
  $('btn-cancel-modal').onclick = closeModal;
  $('gm-save').onclick = () => {
    const date = $('gm-date').value || today;
    if (date > today) { toast('A data não pode ser no futuro.'); return; }
    if (born && date < b.birthDate) { toast('A data é anterior ao nascimento.'); return; }
    const w = parseWeightKg($('gm-weight').value), l = parseNum($('gm-length').value), h = parseNum($('gm-head').value);
    if ([w, l, h].some((x) => Number.isNaN(x))) { toast('Use apenas números (ex.: 3,2).'); return; }
    if (w === null && l === null && h === null) { toast('Informe pelo menos uma medida 🙂'); return; }
    if (w !== null && (w < 0.3 || w > 30)) { toast('Peso fora do esperado (0,3 a 30 kg).'); return; }
    if (l !== null && (l < 20 || l > 130)) { toast('Comprimento fora do esperado (20 a 130 cm).'); return; }
    if (h !== null && (h < 20 || h > 60)) { toast('Perímetro cefálico fora do esperado (20 a 60 cm).'); return; }
    state.growth.push({
      id: uid(), babyId: b.id, date, weightKg: w, lengthCm: l, headCm: h,
      note: $('gm-note').value.trim(), at: Date.now(),
    });
    save(); closeModal(); renderAll(); toast('Medidas registradas no histórico ✅');
  };
  $('gm-note').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('gm-save').click(); });
}

const ALLERGY_SUGGESTIONS = ['Proteína do leite de vaca (APLV)', 'Ovo', 'Soja', 'Glúten', 'Amendoim', 'Peixe', 'Poeira / ácaros', 'Medicamento', 'Picada de inseto', 'Pele atópica'];
const ILLNESS_SUGGESTIONS = ['Resfriado', 'Febre', 'Bronquiolite', 'Refluxo', 'Icterícia', 'Conjuntivite', 'Otite', 'Assadura', 'Candidíase (sapinho)', 'Diarreia', 'Gripe', 'Virose'];

function openHealthModal(kind) {
  const b = curBaby(), today = dateStr(Date.now());
  const isA = kind === 'allergy';
  const born = ageDaysAt(b, today) >= 0;
  openModal(`
    <h3>${isA ? '🤧 Nova alergia' : '🤒 Nova doença'} · ${esc(babyName(b))}</h3>
    <p class="lead">${isA ? 'Anote a alergia e quando apareceu.' : 'Anote a doença e quando começou. Depois você pode marcar como resolvida.'} Nada do histórico é apagado.</p>
    <div class="fields">
      ${field(isA ? 'Alergia a' : 'Doença / problema', `<input id="hl-name" type="text" list="hl-list" maxlength="60" placeholder="${isA ? 'ex.: leite de vaca' : 'ex.: resfriado'}" autocomplete="off"><datalist id="hl-list">${(isA ? ALLERGY_SUGGESTIONS : ILLNESS_SUGGESTIONS).map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`)}
      ${field(isA ? 'Quando percebeu?' : 'Começou em', `<input id="hl-date" type="date" value="${today}" ${born ? `min="${esc(b.birthDate)}"` : ''} max="${today}">`)}
      ${isA
        ? field('Gravidade', `<select id="hl-sev"><option value="">Não sei</option><option>Leve</option><option>Moderada</option><option>Grave</option></select>`)
        : field('Já terminou? Data do fim (opcional)', `<input id="hl-end" type="date" max="${today}">`)}
      ${field(isA ? 'Sintomas / observações (opcional)' : 'Sintomas / tratamento (opcional)', `<input id="hl-note" type="text" maxlength="200" placeholder="${isA ? 'ex.: manchas na pele após mamar' : 'ex.: febre 38°, tomou xarope'}" autocomplete="off">`)}
    </div>
    ${modalButtons('hl-save', 'Salvar')}`);
  $('btn-cancel-modal').onclick = closeModal;
  $('hl-save').onclick = () => {
    const name = $('hl-name').value.trim();
    if (!name) { $('hl-name').focus(); toast('Escreva o nome primeiro 🙂'); return; }
    const date = $('hl-date').value || today;
    if (date > today) { toast('A data não pode ser no futuro.'); return; }
    if (born && date < b.birthDate) { toast('A data é anterior ao nascimento.'); return; }
    const endEl = $('hl-end'), endDate = endEl && endEl.value ? endEl.value : null;
    if (endDate && endDate < date) { toast('O fim não pode ser antes do início.'); return; }
    state.health.push({
      id: uid(), babyId: b.id, kind, name, date, endDate, severity: isA ? ($('hl-sev').value || null) : null,
      note: $('hl-note').value.trim(), at: Date.now(),
    });
    save(); closeModal(); renderAll(); toast(isA ? 'Alergia registrada ✅' : 'Doença registrada ✅');
  };
}

function openResolveModal(id) {
  const h = state.health.find((x) => x.id === id);
  if (!h) return;
  const today = dateStr(Date.now());
  openModal(`
    <h3>Marcar como resolvido</h3>
    <p class="lead">${esc(h.name)} · desde ${fmtDateBR(h.date)}</p>
    <div class="fields">${field('Resolvido em', `<input id="rs-date" type="date" value="${today}" min="${esc(h.date)}" max="${today}">`)}</div>
    ${modalButtons('rs-save', 'Confirmar')}`);
  $('btn-cancel-modal').onclick = closeModal;
  $('rs-save').onclick = () => {
    const d = $('rs-date').value || today;
    if (d < h.date) { toast('O fim não pode ser antes do início.'); return; }
    h.endDate = d;
    save(); closeModal(); renderAll(); toast('Registro atualizado ✅');
  };
}

function confirmDeleteGrowth(id) {
  const g = state.growth.find((x) => x.id === id);
  if (!g) return;
  confirmModal('Excluir medida?', `Medidas de ${fmtDateBR(g.date)}.<br>Use só para corrigir um erro de digitação. Essa ação não pode ser desfeita.`, 'Excluir', () => {
    state.growth = state.growth.filter((x) => x.id !== id);
    save(); renderAll(); toast('Medida excluída');
  });
}
function confirmDeleteHealth(id) {
  const h = state.health.find((x) => x.id === id);
  if (!h) return;
  confirmModal('Excluir registro?', `${esc(h.name)} · ${fmtDateBR(h.date)}.<br>Use só para corrigir um erro. Essa ação não pode ser desfeita.`, 'Excluir', () => {
    state.health = state.health.filter((x) => x.id !== id);
    save(); renderAll(); toast('Registro excluído');
  });
}

// ----- Cadastro / edição de bebê -----
function babyFormHtml(b) {
  const weeks = Array.from({ length: 21 }, (_, i) => 22 + i);
  const today = dateStr(Date.now());
  return `
    <div class="photo-row">
      <button id="bf-photo-btn" class="photo-btn" type="button" aria-label="Escolher foto"></button>
      <input id="bf-photo" type="file" accept="image/*" hidden>
      <span class="muted">Toque para escolher uma foto.<br><a href="#" id="bf-photo-remove" style="color:var(--fox-dark)">Remover foto</a></span>
    </div>
    <div class="fields">
      ${field('Nome do bebê', `<input id="bf-name" type="text" maxlength="30" value="${esc(b.name)}" autocomplete="off">`)}
      ${field('Sexo (para comparar com a referência da OMS)', `<select id="bf-sex"><option value="">Não informar</option><option value="F" ${b.sex === 'F' ? 'selected' : ''}>Menina</option><option value="M" ${b.sex === 'M' ? 'selected' : ''}>Menino</option></select>`)}
      ${field('Data de nascimento (ou data prevista do parto)', `<input id="bf-birth" type="date" value="${esc(b.birthDate)}" max="${dateStr(Date.now() + 300 * DAY_MS)}">`)}
      <div class="two">
        ${field('Idade gestacional ao nascer', `<select id="bf-gw">${weeks.map((w) => `<option value="${w}" ${w === (b.gestWeeks ?? 40) ? 'selected' : ''}>${w} semanas</option>`).join('')}</select>`)}
        ${field('+ dias', `<select id="bf-gd">${[0, 1, 2, 3, 4, 5, 6].map((d) => `<option value="${d}" ${d === (b.gestDays || 0) ? 'selected' : ''}>${d} ${d === 1 ? 'dia' : 'dias'}</option>`).join('')}</select>`)}
      </div>
      <p class="muted" style="margin-top:-4px">Nasceu antes de 37 semanas? O app usa a idade corrigida nas comparações. Se ainda não nasceu, informe a data prevista.</p>
      <div class="two">
        ${field('Peso ao nascer (kg)', `<input id="bf-bw" type="text" inputmode="decimal" placeholder="opcional" autocomplete="off">`)}
        ${field('Comprimento ao nascer (cm)', `<input id="bf-bl" type="text" inputmode="decimal" placeholder="opcional" autocomplete="off">`)}
      </div>
    </div>`;
}

// Liga a foto e devolve a função que lê/valida o formulário (ou null se inválido)
function bindBabyForm(b) {
  let photo = b.photo;
  const inner = () => (photo ? `<img src="${esc(photo)}" alt="Foto">` : esc((($('bf-name').value || 'B').trim().charAt(0) || 'B').toUpperCase()));
  $('bf-photo-btn').innerHTML = inner();
  $('bf-photo-btn').onclick = () => $('bf-photo').click();
  $('bf-name').addEventListener('input', () => { if (!photo) $('bf-photo-btn').innerHTML = inner(); });
  $('bf-photo').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try { photo = await resizeImage(file); $('bf-photo-btn').innerHTML = inner(); }
    catch (err) { toast('Não consegui ler essa imagem.'); }
  };
  $('bf-photo-remove').onclick = (e) => { e.preventDefault(); photo = null; $('bf-photo-btn').innerHTML = inner(); };
  return () => {
    const bw = parseWeightKg($('bf-bw').value), bl = parseNum($('bf-bl').value);
    if (Number.isNaN(bw) || Number.isNaN(bl)) { toast('Use apenas números nos dados de nascimento.'); return null; }
    if ((bw !== null && (bw < 0.3 || bw > 8)) || (bl !== null && (bl < 20 || bl > 65))) { toast('Peso ou comprimento ao nascer fora do esperado.'); return null; }
    return {
      name: $('bf-name').value.trim() || 'Bebê',
      sex: $('bf-sex').value || null,
      birthDate: $('bf-birth').value || b.birthDate,
      gestWeeks: parseInt($('bf-gw').value, 10) || 40,
      gestDays: parseInt($('bf-gd').value, 10) || 0,
      photo, bw, bl,
    };
  };
}

// Peso/comprimento ao nascer viram a primeira medida do histórico (na data do nascimento)
function applyBirthMeasure(b, bw, bl) {
  if (bw === null && bl === null) return;
  let rec = state.growth.find((g) => g.babyId === b.id && g.birth);
  if (!rec) { rec = { id: uid(), babyId: b.id, birth: true, note: 'Ao nascer', at: Date.now(), weightKg: null, lengthCm: null, headCm: null }; state.growth.push(rec); }
  rec.date = b.birthDate;
  if (bw !== null) rec.weightKg = bw;
  if (bl !== null) rec.lengthCm = bl;
}

function openBabyModal(id) {
  const existing = id ? state.babies.find((x) => x.id === id) : null;
  const b = existing || newBaby({ name: '', birthDate: dateStr(Date.now()) });
  const ord = existing ? state.babies.indexOf(existing) + 1 : state.babies.length + 1;
  openModal(`
    <h3>${existing ? `Editar ${esc(babyName(existing))}` : `${ord}º bebê`}</h3>
    <p class="lead">${existing ? 'Atualize os dados deste bebê.' : 'Gêmeos ou outro bebê? Cada um tem seus próprios registros, medidas e histórico.'}</p>
    ${babyFormHtml(b)}
    <div class="modal-actions">
      <button id="btn-cancel-modal" class="btn ghost">Cancelar</button>
      <button id="bf-save" class="btn fox">${existing ? 'Salvar' : 'Adicionar bebê'}</button>
    </div>
    ${existing && state.babies.length > 1 ? '<button id="bf-delete" class="btn ghost block" style="margin-top:12px;color:var(--danger)">Excluir este bebê e todos os registros dele</button>' : ''}`);
  const read = bindBabyForm(b);
  $('btn-cancel-modal').onclick = closeModal;
  $('bf-save').onclick = () => {
    const v = read();
    if (!v) return;
    const { bw, bl, ...fields } = v;
    let target = existing;
    if (existing) Object.assign(existing, fields);
    else { target = newBaby(fields); state.babies.push(target); state.activeBabyId = target.id; }
    applyBirthMeasure(target, bw, bl);
    save(); closeModal(); renderAll(); toast(existing ? 'Bebê atualizado!' : `${babyName(target)} adicionado 💛`);
  };
  const del = $('bf-delete');
  if (del) del.onclick = () => confirmModal(`Excluir ${esc(babyName(existing))}?`,
    'Todos os registros desse bebê (mamadas, sono, fraldas, medidas, alergias e doenças) serão apagados. Essa ação não pode ser desfeita.', 'Excluir tudo', () => {
      state.babies = state.babies.filter((x) => x.id !== existing.id);
      ['events', 'growth', 'health'].forEach((k) => { state[k] = state[k].filter((x) => x.babyId !== existing.id); });
      delete state.activeFeeds[existing.id]; delete state.activeSleeps[existing.id];
      if (state.activeBabyId === existing.id) state.activeBabyId = state.babies[0].id;
      save(); renderAll(); toast('Bebê excluído');
    });
}

// Última medida (para o relatório)
function growthSummaryText() {
  const b = curBaby();
  const parts = Object.keys(METRICS).map((k) => {
    const last = growthSeries(b, k).pop();
    if (!last) return null;
    const a = assess(b, k, last[METRICS[k].key], last.date);
    return `${METRICS[k].label.replace('Perímetro cefálico', 'Cabeça')} ${fmtMetricValue(k, last[METRICS[k].key])} (${fmtDateBR(last.date)}${a.cls ? ` · ${a.cls.label.toLowerCase()}` : ''})`;
  }).filter(Boolean);
  const active = babyHealth().filter((h) => !h.endDate).map((h) => h.name);
  const lines = [];
  if (parts.length) lines.push(`📏 ${parts.join(' · ')}`);
  if (active.length) lines.push(`⚠️ Em acompanhamento: ${active.join(', ')}`);
  return lines;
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
  const b = curBaby();
  openModal(`
    <h3>Perfil &amp; nuvem</h3>
    <p class="lead">Seus bebês e sua conta.</p>
    <div class="section-title">Bebês</div>
    <div class="baby-list">
      ${state.babies.map((x, i) => `
        <button class="baby-row${x.id === b.id ? ' is-active' : ''}" data-edit-baby="${esc(x.id)}">
          <span class="avatar">${x.photo ? `<img src="${esc(x.photo)}" alt="">` : esc(babyName(x).charAt(0).toUpperCase())}</span>
          <span class="baby-row-text"><b>${state.babies.length > 1 ? `${i + 1}º · ` : ''}${esc(babyName(x))}</b><small>${esc(babyAgeLabel(x.birthDate))}${isPreterm(x) ? ` · ${termLabel(gestAtBirth(x))}` : ''}</small></span>
          <span class="muted">Editar</span>
        </button>`).join('')}
    </div>
    <button id="pf-add-baby" class="btn fox block" style="margin-top:10px">+ Adicionar bebê (gêmeos?)</button>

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
  $('pf-add-baby').onclick = () => openBabyModal(null);
  document.querySelectorAll('[data-edit-baby]').forEach((x) => { x.onclick = () => openBabyModal(x.dataset.editBaby); });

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
      Object.assign(state, normalizeData(data));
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
    b.onclick = () => { if (curFeed()) return; ui.side = b.dataset.feedSide; renderFeedCard(); };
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
  const last = babyEvents().filter((e) => e.type === 'feed' && e.detail !== 'Mamadeira').sort((a, b) => b.startTime - a.startTime)[0];
  if (last) ui.side = last.detail === 'Peito Esquerdo' ? 'Peito Direito' : 'Peito Esquerdo';
  bindUI();
  renderAll();
  setInterval(() => { renderHeader(); renderTimers(); }, 1000);
  cloud.init();
}
init();
