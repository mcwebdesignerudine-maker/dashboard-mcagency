import { getStore } from '@netlify/blobs';
import crypto from 'node:crypto';

const STORE_NAME = 'mc-agency-dashboard';
const STATE_KEY = 'state-v1';
const TOKEN_TTL_SECONDS = 12 * 60 * 60;
const COLLECTIONS = ['projects', 'contents', 'metrics', 'appointments', 'requests', 'invoices'];
const CHANNELS = ['instagram', 'facebook', 'ads', 'website'];
const METRIC_KEYS = [
  'views', 'reach', 'interactions', 'followers', 'profileVisits', 'messages',
  'spend', 'impressions', 'clicks', 'results', 'sessions', 'contacts', 'calls'
];
const loginAttempts = new Map();

function nowIso() { return new Date().toISOString(); }
function id(prefix) { return `${prefix}_${crypto.randomUUID()}`; }
function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff'
    },
    body: JSON.stringify(body)
  };
}
function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}
function cleanString(value, field, max = 500, required = false) {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') fail(400, `${field} non valido`);
  const cleaned = value.trim();
  if (required && !cleaned) fail(400, `${field} obbligatorio`);
  if (cleaned.length > max) fail(400, `${field} troppo lungo`);
  return cleaned;
}
function cleanNumber(value, field, { min = 0, max = 100000000, required = false } = {}) {
  if (value === '' || value === undefined || value === null) {
    if (required) fail(400, `${field} obbligatorio`);
    return 0;
  }
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) fail(400, `${field} non valido`);
  return Math.round(number * 100) / 100;
}
function cleanDate(value, field, required = false) {
  const date = cleanString(value, field, 10, required);
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(400, `${field} non valida`);
  if (date && Number.isNaN(Date.parse(`${date}T00:00:00Z`))) fail(400, `${field} non valida`);
  return date;
}
function cleanMonth(value) {
  const month = cleanString(value, 'Mese', 7, true);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) fail(400, 'Mese non valido');
  return month;
}
function cleanEnum(value, field, allowed, fallback) {
  const cleaned = cleanString(value || fallback, field, 40, true);
  if (!allowed.includes(cleaned)) fail(400, `${field} non valido`);
  return cleaned;
}
function timingSafeEqualText(a, b) {
  const left = crypto.createHash('sha256').update(String(a)).digest();
  const right = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(left, right);
}
function hashCode(code, salt) {
  return crypto.createHash('sha256').update(`${salt}:${code}`).digest('hex');
}
function makeClientCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(12);
  const raw = [...bytes].map((byte) => alphabet[byte % alphabet.length]).join('');
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}
function signToken(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${signature}`;
}
function verifyToken(token, secret) {
  if (!token || typeof token !== 'string') fail(401, 'Accesso richiesto');
  const [body, signature] = token.split('.');
  if (!body || !signature) fail(401, 'Sessione non valida');
  const expected = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  if (!timingSafeEqualText(signature, expected)) fail(401, 'Sessione non valida');
  let payload;
  try { payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); }
  catch { fail(401, 'Sessione non valida'); }
  if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) fail(401, 'Sessione scaduta, accedi di nuovo');
  if (!['agency', 'client'].includes(payload.role)) fail(401, 'Sessione non valida');
  if (payload.role === 'client' && !payload.clientId) fail(401, 'Sessione non valida');
  return payload;
}
function seedState() {
  const createdAt = nowIso();
  const clientId = 'client_digaspero';
  return {
    version: 1,
    clients: [{
      id: clientId,
      name: 'Di Gaspero',
      monthlyFee: 900,
      notes: 'Canone mensile: sito, consulenza, gestione social e video.',
      accessCodeHash: null,
      accessCodeSalt: null,
      createdAt,
      updatedAt: createdAt
    }],
    projects: [
      {
        id: 'project_digaspero_sito', clientId, title: 'Sito web Di Gaspero',
        description: 'Sito aziendale realizzato da MC Agency.', status: 'completed',
        progress: 100, dueDate: '', createdAt, updatedAt: createdAt
      },
      {
        id: 'project_digaspero_social', clientId, title: 'Gestione social e video',
        description: 'Attività continuativa di contenuti e gestione social.', status: 'in_progress',
        progress: 50, dueDate: '', createdAt, updatedAt: createdAt
      }
    ],
    contents: [], metrics: [], appointments: [], requests: [], invoices: []
  };
}
function normalizeState(state) {
  const base = seedState();
  if (!state || typeof state !== 'object') return base;
  return {
    version: 1,
    clients: Array.isArray(state.clients) ? state.clients : [],
    projects: Array.isArray(state.projects) ? state.projects : [],
    contents: Array.isArray(state.contents) ? state.contents : [],
    metrics: Array.isArray(state.metrics) ? state.metrics : [],
    appointments: Array.isArray(state.appointments) ? state.appointments : [],
    requests: Array.isArray(state.requests) ? state.requests : [],
    invoices: Array.isArray(state.invoices) ? state.invoices : []
  };
}
async function readState(store) {
  const result = await store.getWithMetadata(STATE_KEY, { type: 'json', consistency: 'strong' });
  if (!result) {
    const state = seedState();
    const written = await store.setJSON(STATE_KEY, state, { onlyIfNew: true });
    if (written?.modified === false) return readState(store);
    return { state, etag: written?.etag || null };
  }
  return { state: normalizeState(result.data), etag: result.etag || null };
}
async function mutateState(store, mutator) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { state, etag } = await readState(store);
    const result = mutator(state);
    const options = etag ? { onlyIfMatch: etag } : {};
    const written = await store.setJSON(STATE_KEY, state, options);
    if (written?.modified !== false) return { state, result };
  }
  fail(409, 'Dati aggiornati da un altro utente: riprova');
}
function publicClient(client, agency = false) {
  const result = {
    id: client.id,
    name: client.name,
    monthlyFee: client.monthlyFee,
    notes: agency ? (client.notes || '') : '',
    createdAt: client.createdAt,
    updatedAt: client.updatedAt
  };
  if (agency) result.hasAccessCode = Boolean(client.accessCodeHash);
  return result;
}
function filteredState(state, auth) {
  if (auth.role === 'agency') {
    return {
      clients: state.clients.map((client) => publicClient(client, true)),
      projects: state.projects,
      contents: state.contents,
      metrics: state.metrics,
      appointments: state.appointments,
      requests: state.requests,
      invoices: state.invoices
    };
  }
  const client = state.clients.find((item) => item.id === auth.clientId);
  if (!client) fail(401, 'Cliente non più attivo');
  const own = (items) => items.filter((item) => item.clientId === auth.clientId);
  return {
    clients: [publicClient(client, false)],
    projects: own(state.projects),
    contents: own(state.contents),
    metrics: own(state.metrics),
    appointments: own(state.appointments),
    requests: own(state.requests),
    invoices: own(state.invoices)
  };
}
function requireAgency(auth) {
  if (auth.role !== 'agency') fail(403, 'Operazione riservata all’agenzia');
}
function requireClientExists(state, clientId) {
  const client = state.clients.find((item) => item.id === clientId);
  if (!client) fail(400, 'Cliente non trovato');
  return client;
}
function sanitizeEntity(collection, input, existing = {}) {
  const base = { ...existing };
  const clientId = cleanString(input.clientId ?? base.clientId, 'Cliente', 100, true);
  const common = {
    id: base.id || id(collection.slice(0, -1)),
    clientId,
    createdAt: base.createdAt || nowIso(),
    updatedAt: nowIso()
  };
  if (collection === 'projects') {
    return {
      ...common,
      title: cleanString(input.title ?? base.title, 'Titolo', 160, true),
      description: cleanString(input.description ?? base.description, 'Descrizione', 1200),
      status: cleanEnum(input.status ?? base.status, 'Stato', ['planned', 'in_progress', 'waiting', 'completed'], 'planned'),
      progress: cleanNumber(input.progress ?? base.progress, 'Avanzamento', { min: 0, max: 100 }),
      dueDate: cleanDate(input.dueDate ?? base.dueDate, 'Scadenza')
    };
  }
  if (collection === 'contents') {
    const mediaUrl = cleanString(input.mediaUrl ?? base.mediaUrl, 'Link anteprima', 1000);
    if (mediaUrl && !/^https?:\/\//i.test(mediaUrl)) fail(400, 'Link anteprima non valido: usa http:// o https://');
    return {
      ...common,
      title: cleanString(input.title ?? base.title, 'Titolo', 160, true),
      type: cleanEnum(input.type ?? base.type, 'Tipo', ['reel', 'post', 'story', 'video', 'altro'], 'post'),
      scheduledDate: cleanDate(input.scheduledDate ?? base.scheduledDate, 'Data pubblicazione'),
      caption: cleanString(input.caption ?? base.caption, 'Testo', 3000),
      mediaUrl,
      status: cleanEnum(input.status ?? base.status, 'Stato', ['draft', 'waiting_approval', 'approved', 'changes_requested', 'published'], 'draft'),
      decisionNote: cleanString(input.decisionNote ?? base.decisionNote, 'Nota cliente', 1000)
    };
  }
  if (collection === 'metrics') {
    const values = {};
    const source = input.values && typeof input.values === 'object' ? input.values : (base.values || {});
    for (const key of METRIC_KEYS) values[key] = cleanNumber(source[key], key, { min: 0, max: 1000000000 });
    return {
      ...common,
      month: cleanMonth(input.month ?? base.month),
      channel: cleanEnum(input.channel ?? base.channel, 'Canale', CHANNELS, 'instagram'),
      values,
      note: cleanString(input.note ?? base.note, 'Nota', 1000)
    };
  }
  if (collection === 'appointments') {
    const time = cleanString(input.time ?? base.time, 'Ora', 5);
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) fail(400, 'Ora non valida');
    return {
      ...common,
      title: cleanString(input.title ?? base.title, 'Titolo', 160, true),
      date: cleanDate(input.date ?? base.date, 'Data', true),
      time,
      location: cleanString(input.location ?? base.location, 'Luogo o link', 500),
      notes: cleanString(input.notes ?? base.notes, 'Note', 1200)
    };
  }
  if (collection === 'requests') {
    return {
      ...common,
      title: cleanString(input.title ?? base.title, 'Titolo', 160, true),
      message: cleanString(input.message ?? base.message, 'Messaggio', 3000, true),
      status: cleanEnum(input.status ?? base.status, 'Stato', ['open', 'in_progress', 'done'], 'open'),
      createdBy: cleanEnum(input.createdBy ?? base.createdBy, 'Autore', ['agency', 'client'], 'agency')
    };
  }
  if (collection === 'invoices') {
    return {
      ...common,
      title: cleanString(input.title ?? base.title, 'Descrizione', 200, true),
      amount: cleanNumber(input.amount ?? base.amount, 'Importo', { min: 0, max: 10000000, required: true }),
      dueDate: cleanDate(input.dueDate ?? base.dueDate, 'Scadenza', true),
      status: cleanEnum(input.status ?? base.status, 'Stato', ['due', 'paid', 'overdue'], 'due'),
      note: cleanString(input.note ?? base.note, 'Nota', 1000)
    };
  }
  fail(400, 'Sezione non valida');
}
function checkRateLimit(event) {
  const ip = event.headers?.['x-nf-client-connection-ip'] || event.headers?.['x-forwarded-for']?.split(',')[0] || 'unknown';
  const key = String(ip).trim();
  const now = Date.now();
  const recent = (loginAttempts.get(key) || []).filter((time) => now - time < 10 * 60 * 1000);
  if (recent.length >= 15) fail(429, 'Troppi tentativi: riprova tra qualche minuto');
  recent.push(now);
  loginAttempts.set(key, recent);
}
function parseBody(event) {
  if (!event.body) return {};
  if (event.body.length > 100000) fail(413, 'Richiesta troppo grande');
  try { return JSON.parse(event.body); }
  catch { fail(400, 'Dati non validi'); }
}
function routeFromEvent(event) {
  const path = event.path || '';
  const marker = '/api/';
  const index = path.indexOf(marker);
  if (index >= 0) return `/${path.slice(index + marker.length)}`.replace(/\/$/, '') || '/';
  const functionMarker = '/.netlify/functions/api';
  const functionIndex = path.indexOf(functionMarker);
  if (functionIndex >= 0) return path.slice(functionIndex + functionMarker.length).replace(/\/$/, '') || '/';
  return path.replace(/\/$/, '') || '/';
}

export function createHandler({ getStoreImpl = getStore, env = process.env } = {}) {
  return async (event) => {
    try {
      const agencyPassword = env.AGENCY_PASSWORD || '';
      const authSecret = env.AUTH_SECRET || '';
      if (!agencyPassword || agencyPassword.length < 10 || authSecret.length < 32) {
        return json(503, {
          error: 'Dashboard non ancora configurata: imposta AGENCY_PASSWORD (minimo 10 caratteri) e AUTH_SECRET (minimo 32 caratteri) nelle variabili d’ambiente Netlify, poi fai un nuovo deploy.'
        });
      }
      const route = routeFromEvent(event);
      const method = event.httpMethod || 'GET';
      const store = getStoreImpl({ name: STORE_NAME, consistency: 'strong' });

      if (method === 'POST' && route === '/login/agency') {
        checkRateLimit(event);
        const body = parseBody(event);
        const password = cleanString(body.password, 'Password', 500, true);
        if (!timingSafeEqualText(password, agencyPassword)) fail(401, 'Password agenzia non corretta');
        const token = signToken({ role: 'agency', exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS }, authSecret);
        return json(200, { token, role: 'agency' });
      }

      if (method === 'POST' && route === '/login/client') {
        checkRateLimit(event);
        const body = parseBody(event);
        const code = cleanString(body.code, 'Codice cliente', 100, true).toUpperCase();
        const { state } = await readState(store);
        const client = state.clients.find((item) => item.accessCodeHash && item.accessCodeSalt &&
          timingSafeEqualText(hashCode(code, item.accessCodeSalt), item.accessCodeHash));
        if (!client) fail(401, 'Codice cliente non corretto o non ancora generato dall’agenzia');
        const token = signToken({
          role: 'client', clientId: client.id,
          exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS
        }, authSecret);
        return json(200, { token, role: 'client', client: publicClient(client, false) });
      }

      const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
      const auth = verifyToken(token, authSecret);

      if (method === 'GET' && route === '/bootstrap') {
        const { state } = await readState(store);
        return json(200, { role: auth.role, clientId: auth.clientId || null, data: filteredState(state, auth) });
      }

      if (method === 'POST' && route === '/mutate') {
        const body = parseBody(event);
        const action = cleanString(body.action, 'Azione', 60, true);
        let extra = {};
        const { state } = await mutateState(store, (draft) => {
          if (action === 'createClient' || action === 'updateClient') {
            requireAgency(auth);
            const existing = action === 'updateClient'
              ? requireClientExists(draft, cleanString(body.id, 'Cliente', 100, true))
              : null;
            const client = {
              ...(existing || {}),
              id: existing?.id || id('client'),
              name: cleanString(body.name ?? existing?.name, 'Nome azienda', 160, true),
              monthlyFee: cleanNumber(body.monthlyFee ?? existing?.monthlyFee, 'Canone mensile', { min: 0, max: 1000000 }),
              notes: cleanString(body.notes ?? existing?.notes, 'Note interne', 1500),
              accessCodeHash: existing?.accessCodeHash || null,
              accessCodeSalt: existing?.accessCodeSalt || null,
              createdAt: existing?.createdAt || nowIso(),
              updatedAt: nowIso()
            };
            if (existing) draft.clients = draft.clients.map((item) => item.id === client.id ? client : item);
            else draft.clients.push(client);
            extra = { client: publicClient(client, true) };
            return;
          }
          if (action === 'deleteClient') {
            requireAgency(auth);
            const clientId = cleanString(body.id, 'Cliente', 100, true);
            requireClientExists(draft, clientId);
            draft.clients = draft.clients.filter((item) => item.id !== clientId);
            for (const collection of COLLECTIONS) {
              draft[collection] = draft[collection].filter((item) => item.clientId !== clientId);
            }
            return;
          }
          if (action === 'regenerateCode') {
            requireAgency(auth);
            const client = requireClientExists(draft, cleanString(body.id, 'Cliente', 100, true));
            const code = makeClientCode();
            const salt = crypto.randomBytes(16).toString('hex');
            client.accessCodeSalt = salt;
            client.accessCodeHash = hashCode(code, salt);
            client.updatedAt = nowIso();
            extra = { clientId: client.id, clientName: client.name, code };
            return;
          }
          if (action === 'upsertEntity') {
            requireAgency(auth);
            const collection = cleanEnum(body.collection, 'Sezione', COLLECTIONS, 'projects');
            const input = body.entity && typeof body.entity === 'object' ? body.entity : {};
            const existing = input.id ? draft[collection].find((item) => item.id === input.id) : null;
            if (input.id && !existing) fail(404, 'Elemento non trovato');
            const entity = sanitizeEntity(collection, input, existing || {});
            requireClientExists(draft, entity.clientId);
            if (collection === 'metrics') {
              const duplicate = draft.metrics.find((item) =>
                item.id !== entity.id && item.clientId === entity.clientId &&
                item.month === entity.month && item.channel === entity.channel);
              if (duplicate) {
                entity.id = duplicate.id;
                entity.createdAt = duplicate.createdAt;
                draft.metrics = draft.metrics.map((item) => item.id === entity.id ? entity : item);
                extra = { entity };
                return;
              }
            }
            if (existing) draft[collection] = draft[collection].map((item) => item.id === entity.id ? entity : item);
            else draft[collection].push(entity);
            extra = { entity };
            return;
          }
          if (action === 'deleteEntity') {
            requireAgency(auth);
            const collection = cleanEnum(body.collection, 'Sezione', COLLECTIONS, 'projects');
            const entityId = cleanString(body.id, 'Elemento', 120, true);
            const before = draft[collection].length;
            draft[collection] = draft[collection].filter((item) => item.id !== entityId);
            if (draft[collection].length === before) fail(404, 'Elemento non trovato');
            return;
          }
          if (action === 'decideContent') {
            if (auth.role !== 'client') fail(403, 'Solo il cliente può approvare i propri contenuti');
            const contentId = cleanString(body.id, 'Contenuto', 120, true);
            const decision = cleanEnum(body.decision, 'Decisione', ['approved', 'changes_requested'], 'approved');
            const content = draft.contents.find((item) => item.id === contentId && item.clientId === auth.clientId);
            if (!content) fail(404, 'Contenuto non trovato');
            content.status = decision;
            content.decisionNote = cleanString(body.note, 'Nota', 1000);
            content.updatedAt = nowIso();
            extra = { entity: content };
            return;
          }
          if (action === 'createRequest') {
            const clientId = auth.role === 'client'
              ? auth.clientId
              : cleanString(body.clientId, 'Cliente', 100, true);
            requireClientExists(draft, clientId);
            const entity = sanitizeEntity('requests', {
              clientId,
              title: body.title,
              message: body.message,
              status: 'open',
              createdBy: auth.role
            });
            draft.requests.push(entity);
            extra = { entity };
            return;
          }
          fail(400, 'Azione non valida');
        });
        return json(200, { ok: true, ...extra, data: filteredState(state, auth) });
      }

      return json(404, { error: 'Endpoint non trovato' });
    } catch (error) {
      const status = Number(error.status) || 500;
      if (status >= 500) console.error(error);
      return json(status, { error: status >= 500 ? 'Errore interno: riprova tra poco' : error.message });
    }
  };
}

const handle = createHandler();

// Formato attuale delle Netlify Functions: fornisce automaticamente l'accesso a Netlify Blobs.
export default async (request, context) => {
  const headers = Object.fromEntries(request.headers);
  if (context?.ip) headers['x-nf-client-connection-ip'] = context.ip;
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const result = await handle({
    httpMethod: request.method,
    path: new URL(request.url).pathname,
    headers,
    body: hasBody ? await request.text() : undefined
  });
  return new Response(result.body, { status: result.statusCode, headers: result.headers });
};
