const $ = (selector) => document.querySelector(selector);
const state = {
  token: sessionStorage.getItem('mcAgencyToken') || '',
  role: sessionStorage.getItem('mcAgencyRole') || '',
  clientId: sessionStorage.getItem('mcAgencyClientId') || '',
  selectedClientId: '',
  section: 'overview',
  analyticsChannel: 'instagram',
  calendarMonth: new Date().toISOString().slice(0, 7),
  data: null
};

const sections = [
  ['overview', 'Panoramica'],
  ['clients', 'Clienti', true],
  ['projects', 'Lavori'],
  ['contents', 'Contenuti'],
  ['analytics', 'Analytics'],
  ['calendar', 'Calendario'],
  ['requests', 'Richieste'],
  ['payments', 'Pagamenti']
];
const labels = {
  planned: 'Pianificato', in_progress: 'In corso', waiting: 'In attesa', completed: 'Completato',
  draft: 'Bozza', waiting_approval: 'Da approvare', approved: 'Approvato',
  changes_requested: 'Modifiche richieste', published: 'Pubblicato',
  open: 'Aperta', done: 'Completata', due: 'Da pagare', paid: 'Pagato', overdue: 'Scaduto',
  reel: 'Reel', post: 'Post', story: 'Storia', video: 'Video', altro: 'Altro',
  instagram: 'Instagram', facebook: 'Facebook', ads: 'Inserzioni', website: 'Sito e contatti'
};
const metricLabels = {
  views: 'Visualizzazioni', reach: 'Copertura', interactions: 'Interazioni', followers: 'Follower',
  profileVisits: 'Visite profilo', messages: 'Messaggi/DM', spend: 'Spesa (€)',
  impressions: 'Impressioni', clicks: 'Clic', results: 'Risultati', sessions: 'Sessioni sito',
  contacts: 'Contatti', calls: 'Chiamate gestite'
};
const channelMetrics = {
  instagram: ['views', 'reach', 'interactions', 'followers', 'profileVisits', 'messages'],
  facebook: ['views', 'reach', 'interactions', 'followers', 'profileVisits', 'messages'],
  ads: ['spend', 'impressions', 'clicks', 'results'],
  website: ['sessions', 'contacts', 'calls', 'messages']
};

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
  }[char]));
}
function money(value) {
  return new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(Number(value || 0));
}
function number(value) {
  return new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 }).format(Number(value || 0));
}
function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('it-IT', { day: '2-digit', month: 'short', year: 'numeric' })
    .format(new Date(`${value}T12:00:00`));
}
function formatMonth(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' })
    .format(new Date(`${value}-15T12:00:00`));
}
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.add('hidden'), 3600);
}
async function api(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: {
      'content-type': 'application/json',
      ...(state.token ? { authorization: `Bearer ${state.token}` } : {}),
      ...(options.headers || {})
    }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || 'Errore di connessione');
  return payload;
}
async function mutate(body) {
  const result = await api('/mutate', { method: 'POST', body: JSON.stringify(body) });
  state.data = result.data;
  ensureSelectedClient();
  render();
  return result;
}
function clients() { return state.data?.clients || []; }
function selectedClient() {
  return clients().find((client) => client.id === state.selectedClientId) || clients()[0] || null;
}
function ensureSelectedClient() {
  if (state.role === 'client') state.selectedClientId = state.clientId;
  if (!clients().some((client) => client.id === state.selectedClientId)) {
    state.selectedClientId = clients()[0]?.id || '';
  }
}
function own(collection) {
  const client = selectedClient();
  if (!client) return [];
  return (state.data?.[collection] || []).filter((item) => item.clientId === client.id);
}
function isAgency() { return state.role === 'agency'; }
function badge(value) { return `<span class="badge">${esc(labels[value] || value || '—')}</span>`; }
function empty(text) { return `<div class="empty">${esc(text)}</div>`; }
function agencyButtons(collection, item) {
  if (!isAgency()) return '';
  return `<div class="actions">
    <button class="secondary" data-action="edit-entity" data-collection="${collection}" data-id="${esc(item.id)}">Modifica</button>
    <button class="danger" data-action="delete-entity" data-collection="${collection}" data-id="${esc(item.id)}">Elimina</button>
  </div>`;
}
function sectionHead(title, subtitle, action = '') {
  return `<div class="section-head"><div><h3>${esc(title)}</h3><p class="muted">${esc(subtitle)}</p></div>${action}</div>`;
}
function addButton(collection, label) {
  return isAgency() ? `<button class="primary" data-action="add-entity" data-collection="${collection}">${esc(label)}</button>` : '';
}

async function loadDashboard() {
  const result = await api('/bootstrap');
  state.role = result.role;
  state.clientId = result.clientId || '';
  state.data = result.data;
  ensureSelectedClient();
  $('#loginView').classList.add('hidden');
  $('#appView').classList.remove('hidden');
  render();
}
function logout() {
  sessionStorage.removeItem('mcAgencyToken');
  sessionStorage.removeItem('mcAgencyRole');
  sessionStorage.removeItem('mcAgencyClientId');
  Object.assign(state, { token: '', role: '', clientId: '', data: null, section: 'overview' });
  $('#appView').classList.add('hidden');
  $('#loginView').classList.remove('hidden');
}
async function login(role, secret) {
  const result = await api(`/login/${role}`, {
    method: 'POST',
    body: JSON.stringify(role === 'agency' ? { password: secret } : { code: secret })
  });
  state.token = result.token;
  state.role = result.role;
  state.clientId = result.client?.id || '';
  sessionStorage.setItem('mcAgencyToken', state.token);
  sessionStorage.setItem('mcAgencyRole', state.role);
  sessionStorage.setItem('mcAgencyClientId', state.clientId);
  await loadDashboard();
}

function renderNav() {
  $('#areaLabel').textContent = isAgency() ? 'Area Agenzia' : `Area Cliente · ${selectedClient()?.name || ''}`;
  $('#clientPickerWrap').classList.toggle('hidden', !isAgency());
  $('#clientPicker').innerHTML = clients().map((client) =>
    `<option value="${esc(client.id)}" ${client.id === state.selectedClientId ? 'selected' : ''}>${esc(client.name)}</option>`
  ).join('');
  $('#mainNav').innerHTML = sections
    .filter(([, , agencyOnly]) => !agencyOnly || isAgency())
    .map(([key, label]) => `<button class="${state.section === key ? 'active' : ''}" data-section="${key}">${label}</button>`)
    .join('');
}
function render() {
  if (!state.data) return;
  ensureSelectedClient();
  renderNav();
  const titles = {
    overview: ['Panoramica', selectedClient()?.name || 'Dashboard'],
    clients: ['Area Agenzia', 'Clienti'],
    projects: ['Lavori', 'Progetti e avanzamento'],
    contents: ['Contenuti', 'Calendario e approvazioni'],
    analytics: ['Analytics', 'Instagram, Facebook, inserzioni e sito'],
    calendar: ['Calendario', 'Appuntamenti'],
    requests: ['Richieste', 'Comunicazioni e attività'],
    payments: ['Pagamenti', 'Canone e scadenze']
  };
  const [eyebrow, title] = titles[state.section] || titles.overview;
  $('#pageEyebrow').textContent = eyebrow;
  $('#pageTitle').textContent = title;
  const renderers = {
    overview: renderOverview, clients: renderClients, projects: renderProjects,
    contents: renderContents, analytics: renderAnalytics, calendar: renderCalendar,
    requests: renderRequests, payments: renderPayments
  };
  $('#pageContent').innerHTML = (renderers[state.section] || renderOverview)();
}

function latestMetric(channel) {
  return own('metrics').filter((item) => item.channel === channel)
    .sort((a, b) => b.month.localeCompare(a.month))[0] || null;
}
function renderOverview() {
  const client = selectedClient();
  if (!client) return empty('Nessun cliente presente. Aggiungilo dalla sezione Clienti.');
  const projects = own('projects');
  const contents = own('contents');
  const appointments = own('appointments').filter((item) => item.date >= new Date().toISOString().slice(0, 10))
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  const requests = own('requests').filter((item) => item.status !== 'done');
  const instagram = latestMetric('instagram');
  const ads = latestMetric('ads');
  return `
    <section class="hero-card glass">
      <div>
        <p class="eyebrow">${isAgency() ? 'Cliente selezionato' : 'La tua area personale'}</p>
        <h2>${esc(client.name)}</h2>
        <p class="muted">${isAgency() ? 'Gestisci lavori, contenuti, analytics, appuntamenti e pagamenti da un unico pannello.' : 'Qui puoi seguire i lavori MC Agency, approvare i contenuti e controllare risultati e appuntamenti.'}</p>
      </div>
      <div class="badge dark">Canone ${money(client.monthlyFee)}/mese</div>
    </section>
    <section class="grid">
      <article class="card glass kpi"><span>Lavori attivi</span><strong>${projects.filter((p) => p.status !== 'completed').length}</strong><small>${projects.filter((p) => p.status === 'completed').length} completati</small></article>
      <article class="card glass kpi"><span>Contenuti da approvare</span><strong>${contents.filter((c) => c.status === 'waiting_approval').length}</strong><small>${contents.length} contenuti totali</small></article>
      <article class="card glass kpi"><span>Interazioni Instagram</span><strong>${instagram ? number(instagram.values.interactions) : '—'}</strong><small>${instagram ? formatMonth(instagram.month) : 'Nessun dato inserito'}</small></article>
      <article class="card glass kpi"><span>Spesa inserzioni</span><strong>${ads ? money(ads.values.spend) : '—'}</strong><small>${ads ? formatMonth(ads.month) : 'Nessun dato inserito'}</small></article>
    </section>
    <section class="grid two">
      <article class="card glass">
        ${sectionHead('Prossimi appuntamenti', 'Incontri e attività programmate')}
        ${appointments.length ? `<div class="item-list">${appointments.slice(0, 4).map(appointmentItem).join('')}</div>` : empty('Nessun appuntamento futuro.')}
      </article>
      <article class="card glass">
        ${sectionHead('Richieste aperte', 'Cose da seguire o completare')}
        ${requests.length ? `<div class="item-list">${requests.slice(0, 4).map(requestItem).join('')}</div>` : empty('Nessuna richiesta aperta.')}
      </article>
    </section>`;
}
function renderClients() {
  if (!isAgency()) return empty('Sezione riservata all’agenzia.');
  return `<section class="card glass">
    ${sectionHead('Clienti', 'Ogni azienda entra con un codice personale e vede solo i propri dati.',
      '<button class="primary" data-action="add-client">Nuovo cliente</button>')}
    ${clients().length ? `<div class="item-list">${clients().map((client) => `
      <article class="item">
        <div class="item-top"><div><h3>${esc(client.name)}</h3><p>${esc(client.notes || 'Nessuna nota interna.')}</p></div>
        <span class="badge ${client.hasAccessCode ? 'dark' : ''}">${client.hasAccessCode ? 'Codice attivo' : 'Codice da generare'}</span></div>
        <div class="meta"><span class="badge">Canone ${money(client.monthlyFee)}/mese</span></div>
        <div class="actions" style="margin-top:16px">
          <button class="secondary" data-action="select-client" data-id="${esc(client.id)}">Apri dashboard</button>
          <button class="secondary" data-action="edit-client" data-id="${esc(client.id)}">Modifica</button>
          <button class="primary" data-action="regenerate-code" data-id="${esc(client.id)}">${client.hasAccessCode ? 'Rigenera codice' : 'Genera codice'}</button>
          <button class="danger" data-action="delete-client" data-id="${esc(client.id)}">Elimina</button>
        </div>
      </article>`).join('')}</div>` : empty('Nessun cliente presente.')}
  </section>`;
}
function renderProjects() {
  const items = own('projects').sort((a, b) => (a.status === 'completed') - (b.status === 'completed'));
  return `<section class="card glass">
    ${sectionHead('Lavori', 'Progetti, stato e percentuale di avanzamento.', addButton('projects', 'Nuovo lavoro'))}
    ${items.length ? `<div class="item-list">${items.map((item) => `
      <article class="item">
        <div class="item-top"><div><h3>${esc(item.title)}</h3><p>${esc(item.description || '')}</p></div>${badge(item.status)}</div>
        <div class="progress" aria-label="Avanzamento ${number(item.progress)}%"><i style="width:${Math.min(100, Math.max(0, item.progress))}%"></i></div>
        <div class="meta"><span class="badge">${number(item.progress)}% completato</span>${item.dueDate ? `<span class="badge">Scadenza ${formatDate(item.dueDate)}</span>` : ''}</div>
        <div style="margin-top:14px">${agencyButtons('projects', item)}</div>
      </article>`).join('')}</div>` : empty('Nessun lavoro inserito.')}
  </section>`;
}
function renderContents() {
  const items = own('contents').sort((a, b) => (a.scheduledDate || '9999').localeCompare(b.scheduledDate || '9999'));
  return `<section class="card glass">
    ${sectionHead('Contenuti', isAgency() ? 'Prepara i contenuti e inviali al cliente per approvazione.' : 'Controlla le anteprime e approva o chiedi modifiche.', addButton('contents', 'Nuovo contenuto'))}
    ${items.length ? `<div class="item-list">${items.map((item) => `
      <article class="item">
        <div class="item-top"><div><h3>${esc(item.title)}</h3><p>${esc(item.caption || '')}</p></div>${badge(item.status)}</div>
        <div class="meta"><span class="badge">${esc(labels[item.type] || item.type)}</span>
        ${item.scheduledDate ? `<span class="badge">${formatDate(item.scheduledDate)}</span>` : ''}
        ${item.mediaUrl ? `<a class="badge" href="${esc(item.mediaUrl)}" target="_blank" rel="noopener">Apri anteprima</a>` : ''}</div>
        ${item.decisionNote ? `<p><strong>Nota cliente:</strong> ${esc(item.decisionNote)}</p>` : ''}
        ${!isAgency() && item.status === 'waiting_approval' ? `<div class="actions" style="margin-top:14px">
          <button class="primary" data-action="approve-content" data-id="${esc(item.id)}">Approva</button>
          <button class="secondary" data-action="changes-content" data-id="${esc(item.id)}">Chiedi modifiche</button>
        </div>` : ''}
        <div style="margin-top:14px">${agencyButtons('contents', item)}</div>
      </article>`).join('')}</div>` : empty('Nessun contenuto inserito.')}
  </section>`;
}
function chartSvg(items, key) {
  if (!items.length) return empty('Inserisci almeno un mese di dati per vedere il grafico.');
  const sorted = [...items].sort((a, b) => a.month.localeCompare(b.month)).slice(-12);
  const max = Math.max(...sorted.map((item) => Number(item.values[key] || 0)), 1);
  const width = 760; const height = 240; const gap = 14;
  const barWidth = Math.max(18, (width - gap * (sorted.length + 1)) / sorted.length);
  const bars = sorted.map((item, index) => {
    const value = Number(item.values[key] || 0);
    const barHeight = Math.max(3, (value / max) * 165);
    const x = gap + index * (barWidth + gap);
    const y = 190 - barHeight;
    return `<g><rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" rx="9" fill="#111"></rect>
      <text x="${x + barWidth / 2}" y="${y - 8}" text-anchor="middle" font-size="12" font-weight="700">${esc(number(value))}</text>
      <text x="${x + barWidth / 2}" y="218" text-anchor="middle" font-size="11" fill="#68686e">${esc(item.month.slice(5))}/${esc(item.month.slice(2, 4))}</text></g>`;
  }).join('');
  return `<div class="chart"><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Grafico ${esc(metricLabels[key])}">${bars}</svg></div>`;
}
function renderAnalytics() {
  const channel = state.analyticsChannel;
  const items = own('metrics').filter((item) => item.channel === channel)
    .sort((a, b) => b.month.localeCompare(a.month));
  const latest = items[0];
  const keys = channelMetrics[channel];
  const primary = channel === 'ads' ? 'results' : channel === 'website' ? 'contacts' : 'interactions';
  const tabs = Object.keys(channelMetrics).map((key) =>
    `<button class="${channel === key ? 'active' : ''}" data-analytics="${key}">${labels[key]}</button>`).join('');
  let derived = '';
  if (channel === 'ads' && latest) {
    const v = latest.values;
    const ctr = v.impressions ? (v.clicks / v.impressions) * 100 : 0;
    const cpc = v.clicks ? v.spend / v.clicks : 0;
    const cpa = v.results ? v.spend / v.results : 0;
    derived = `<section class="grid three">
      <article class="card glass kpi"><span>CTR</span><strong>${number(ctr)}%</strong><small>Clic su impressioni</small></article>
      <article class="card glass kpi"><span>Costo per clic</span><strong>${money(cpc)}</strong><small>Ultimo mese inserito</small></article>
      <article class="card glass kpi"><span>Costo per risultato</span><strong>${money(cpa)}</strong><small>Ultimo mese inserito</small></article>
    </section>`;
  }
  return `
    <section class="card glass">
      ${sectionHead('Analytics', 'Dati mensili inseriti dall’agenzia. Il collegamento automatico a Meta e Google può essere aggiunto in seguito.', addButton('metrics', 'Inserisci mese'))}
      <div class="tabs">${tabs}</div>
    </section>
    ${latest ? `<section class="grid">${keys.map((key) => `
      <article class="card glass kpi"><span>${metricLabels[key]}</span>
      <strong>${key === 'spend' ? money(latest.values[key]) : number(latest.values[key])}</strong>
      <small>${formatMonth(latest.month)}</small></article>`).join('')}</section>` : empty(`Nessun dato ${labels[channel]} inserito.`)}
    ${derived}
    <section class="card glass">
      ${sectionHead(`Andamento ${metricLabels[primary].toLowerCase()}`, 'Ultimi mesi disponibili')}
      ${chartSvg(items, primary)}
    </section>
    <section class="card glass">
      ${sectionHead('Storico mensile', 'Correggi o elimina i dati dalla vista agenzia.')}
      ${items.length ? `<div class="table-wrap"><table><thead><tr><th>Mese</th>${keys.map((key) => `<th>${metricLabels[key]}</th>`).join('')}<th></th></tr></thead>
      <tbody>${items.map((item) => `<tr><td><strong>${formatMonth(item.month)}</strong>${item.note ? `<br><small>${esc(item.note)}</small>` : ''}</td>
        ${keys.map((key) => `<td>${key === 'spend' ? money(item.values[key]) : number(item.values[key])}</td>`).join('')}
        <td>${agencyButtons('metrics', item)}</td></tr>`).join('')}</tbody></table></div>` : empty('Nessuno storico disponibile.')}
    </section>`;
}
function appointmentItem(item) {
  return `<article class="item">
    <div class="item-top"><div><h3>${esc(item.title)}</h3><p>${esc(item.notes || '')}</p></div>
    <span class="badge dark">${formatDate(item.date)}${item.time ? ` · ${esc(item.time)}` : ''}</span></div>
    ${item.location ? `<div class="meta"><span class="badge">${esc(item.location)}</span></div>` : ''}
    <div style="margin-top:14px">${agencyButtons('appointments', item)}</div>
  </article>`;
}
function renderCalendar() {
  const [year, month] = state.calendarMonth.split('-').map(Number);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const startOffset = (first.getUTCDay() + 6) % 7;
  const start = new Date(Date.UTC(year, month - 1, 1 - startOffset));
  const appointments = own('appointments');
  const today = new Date().toISOString().slice(0, 10);
  const days = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start.getTime() + index * 86400000);
    const iso = date.toISOString().slice(0, 10);
    const events = appointments.filter((item) => item.date === iso);
    return `<div class="calendar-day ${date.getUTCMonth() !== month - 1 ? 'outside' : ''} ${iso === today ? 'today' : ''}">
      <b>${date.getUTCDate()}</b>
      ${events.map((item) => `<div class="calendar-event">${item.time ? `${esc(item.time)} ` : ''}${esc(item.title)}</div>`).join('')}
    </div>`;
  }).join('');
  const upcoming = appointments.filter((item) => item.date >= today)
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  return `<section class="card glass">
      <div class="section-head">
        <div><h3>${formatMonth(state.calendarMonth)}</h3><p class="muted">Gli appuntamenti inseriti dall’agenzia sono visibili al cliente.</p></div>
        <div class="actions">
          <button class="secondary" data-action="calendar-prev">← Mese prima</button>
          <button class="secondary" data-action="calendar-next">Mese dopo →</button>
          ${addButton('appointments', 'Nuovo appuntamento')}
        </div>
      </div>
      <div class="calendar-grid" aria-label="Calendario mensile">${days}</div>
    </section>
    <section class="card glass">
      ${sectionHead('Prossimi appuntamenti', 'Elenco in ordine di data')}
      ${upcoming.length ? `<div class="item-list">${upcoming.map(appointmentItem).join('')}</div>` : empty('Nessun appuntamento futuro.')}
    </section>`;
}
function requestItem(item) {
  return `<article class="item">
    <div class="item-top"><div><h3>${esc(item.title)}</h3><p>${esc(item.message)}</p></div>${badge(item.status)}</div>
    <div class="meta"><span class="badge">${item.createdBy === 'client' ? 'Dal cliente' : 'Dall’agenzia'}</span>
    <span class="badge">${new Intl.DateTimeFormat('it-IT').format(new Date(item.createdAt))}</span></div>
    <div style="margin-top:14px">${agencyButtons('requests', item)}</div>
  </article>`;
}
function renderRequests() {
  const items = own('requests').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return `<section class="card glass">
    ${sectionHead('Richieste', isAgency() ? 'Richieste del cliente e attività da seguire.' : 'Invia una richiesta a MC Agency e segui lo stato.',
      `<button class="primary" data-action="add-request">Nuova richiesta</button>`)}
    ${items.length ? `<div class="item-list">${items.map(requestItem).join('')}</div>` : empty('Nessuna richiesta presente.')}
  </section>`;
}
function renderPayments() {
  const client = selectedClient();
  const items = own('invoices').sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  const paid = items.filter((item) => item.status === 'paid').reduce((sum, item) => sum + item.amount, 0);
  const due = items.filter((item) => item.status !== 'paid').reduce((sum, item) => sum + item.amount, 0);
  return `
    <section class="grid three">
      <article class="card glass kpi"><span>Canone mensile</span><strong>${money(client?.monthlyFee || 0)}</strong><small>Importo concordato</small></article>
      <article class="card glass kpi"><span>Totale pagato registrato</span><strong>${money(paid)}</strong><small>Solo pagamenti inseriti in dashboard</small></article>
      <article class="card glass kpi"><span>Da pagare registrato</span><strong>${money(due)}</strong><small>Scadenze aperte o scadute</small></article>
    </section>
    <section class="card glass">
      ${sectionHead('Pagamenti e scadenze', 'La dashboard non sostituisce fatture e contabilità ufficiale.', addButton('invoices', 'Nuovo pagamento'))}
      ${items.length ? `<div class="item-list">${items.map((item) => `
        <article class="item">
          <div class="item-top"><div><h3>${esc(item.title)}</h3><p>${esc(item.note || '')}</p></div>${badge(item.status)}</div>
          <div class="meta"><span class="badge dark">${money(item.amount)}</span><span class="badge">Scadenza ${formatDate(item.dueDate)}</span></div>
          <div style="margin-top:14px">${agencyButtons('invoices', item)}</div>
        </article>`).join('')}</div>` : empty('Nessun pagamento inserito.')}
    </section>`;
}

let modalSubmit = null;
function openModal(title, fields, values = {}, submitLabel = 'Salva') {
  $('#modalTitle').textContent = title;
  const form = $('#modalForm');
  form.innerHTML = `<div class="form-grid two">${fields.map((field) => {
    const value = values[field.name] ?? field.default ?? '';
    const wide = field.wide ? ' style="grid-column:1/-1"' : '';
    if (field.type === 'select') {
      return `<label${wide}>${esc(field.label)}<select name="${field.name}" ${field.required ? 'required' : ''}>
        ${field.options.map(([optionValue, optionLabel]) => `<option value="${esc(optionValue)}" ${String(value) === String(optionValue) ? 'selected' : ''}>${esc(optionLabel)}</option>`).join('')}
      </select></label>`;
    }
    if (field.type === 'textarea') {
      return `<label${wide}>${esc(field.label)}<textarea name="${field.name}" ${field.required ? 'required' : ''}>${esc(value)}</textarea></label>`;
    }
    return `<label${wide}>${esc(field.label)}<input name="${field.name}" type="${field.type || 'text'}"
      value="${esc(value)}" ${field.step ? `step="${field.step}"` : ''} ${field.min !== undefined ? `min="${field.min}"` : ''}
      ${field.max !== undefined ? `max="${field.max}"` : ''} ${field.required ? 'required' : ''}></label>`;
  }).join('')}</div>
  <div class="form-actions">
    <button class="secondary" type="button" data-action="close-modal">Annulla</button>
    <button class="primary" type="submit">${esc(submitLabel)}</button>
  </div>`;
  $('#modalBackdrop').classList.remove('hidden');
  form.querySelector('input,select,textarea')?.focus();
  return new Promise((resolve) => { modalSubmit = resolve; });
}
function closeModal(result = null) {
  $('#modalBackdrop').classList.add('hidden');
  if (modalSubmit) modalSubmit(result);
  modalSubmit = null;
}
function clientField() {
  return {
    name: 'clientId', label: 'Cliente', type: 'select', required: true,
    options: clients().map((client) => [client.id, client.name])
  };
}
function entityConfig(collection, item = {}) {
  const configs = {
    projects: {
      title: item.id ? 'Modifica lavoro' : 'Nuovo lavoro',
      fields: [clientField(),
        { name: 'title', label: 'Titolo', required: true, wide: true },
        { name: 'description', label: 'Descrizione', type: 'textarea', wide: true },
        { name: 'status', label: 'Stato', type: 'select', options: [['planned','Pianificato'],['in_progress','In corso'],['waiting','In attesa'],['completed','Completato']] },
        { name: 'progress', label: 'Avanzamento %', type: 'number', min: 0, max: 100, step: 1 },
        { name: 'dueDate', label: 'Scadenza', type: 'date' }]
    },
    contents: {
      title: item.id ? 'Modifica contenuto' : 'Nuovo contenuto',
      fields: [clientField(),
        { name: 'title', label: 'Titolo', required: true, wide: true },
        { name: 'type', label: 'Tipo', type: 'select', options: [['reel','Reel'],['post','Post'],['story','Storia'],['video','Video'],['altro','Altro']] },
        { name: 'scheduledDate', label: 'Data pubblicazione', type: 'date' },
        { name: 'status', label: 'Stato', type: 'select', options: [['draft','Bozza'],['waiting_approval','Da approvare'],['approved','Approvato'],['changes_requested','Modifiche richieste'],['published','Pubblicato']] },
        { name: 'mediaUrl', label: 'Link anteprima', type: 'url', wide: true },
        { name: 'caption', label: 'Testo / descrizione', type: 'textarea', wide: true }]
    },
    appointments: {
      title: item.id ? 'Modifica appuntamento' : 'Nuovo appuntamento',
      fields: [clientField(),
        { name: 'title', label: 'Titolo', required: true, wide: true },
        { name: 'date', label: 'Data', type: 'date', required: true },
        { name: 'time', label: 'Ora', type: 'time' },
        { name: 'location', label: 'Luogo o link', wide: true },
        { name: 'notes', label: 'Note', type: 'textarea', wide: true }]
    },
    requests: {
      title: item.id ? 'Modifica richiesta' : 'Nuova richiesta',
      fields: [clientField(),
        { name: 'title', label: 'Titolo', required: true, wide: true },
        { name: 'message', label: 'Messaggio', type: 'textarea', required: true, wide: true },
        { name: 'status', label: 'Stato', type: 'select', options: [['open','Aperta'],['in_progress','In corso'],['done','Completata']] },
        { name: 'createdBy', label: 'Autore', type: 'select', options: [['agency','Agenzia'],['client','Cliente']] }]
    },
    invoices: {
      title: item.id ? 'Modifica pagamento' : 'Nuovo pagamento',
      fields: [clientField(),
        { name: 'title', label: 'Descrizione', required: true, wide: true },
        { name: 'amount', label: 'Importo €', type: 'number', min: 0, step: '0.01', required: true },
        { name: 'dueDate', label: 'Scadenza', type: 'date', required: true },
        { name: 'status', label: 'Stato', type: 'select', options: [['due','Da pagare'],['paid','Pagato'],['overdue','Scaduto']] },
        { name: 'note', label: 'Nota', type: 'textarea', wide: true }]
    }
  };
  return configs[collection];
}
async function editEntity(collection, item = {}) {
  if (collection === 'metrics') return editMetric(item);
  const config = entityConfig(collection, item);
  const values = { clientId: state.selectedClientId, ...item };
  const result = await openModal(config.title, config.fields, values);
  if (!result) return;
  await mutate({ action: 'upsertEntity', collection, entity: { ...item, ...result } });
  toast('Salvato correttamente.');
}
async function editMetric(item = {}) {
  const channel = item.channel || state.analyticsChannel;
  const fields = [clientField(),
    { name: 'month', label: 'Mese', type: 'month', required: true },
    { name: 'channel', label: 'Canale', type: 'select', options: Object.keys(channelMetrics).map((key) => [key, labels[key]]) },
    ...[...new Set(Object.values(channelMetrics).flat())].map((key) => ({
      name: `metric_${key}`, label: metricLabels[key], type: 'number', min: 0, step: '0.01'
    })),
    { name: 'note', label: 'Nota', type: 'textarea', wide: true }];
  const values = {
    clientId: state.selectedClientId,
    month: item.month || new Date().toISOString().slice(0, 7),
    channel,
    note: item.note || '',
    ...Object.fromEntries(Object.entries(item.values || {}).map(([key, value]) => [`metric_${key}`, value]))
  };
  const result = await openModal(item.id ? 'Modifica analytics' : 'Inserisci analytics mensili', fields, values);
  if (!result) return;
  const metricValues = {};
  for (const key of [...new Set(Object.values(channelMetrics).flat())]) {
    metricValues[key] = result[`metric_${key}`] || 0;
  }
  await mutate({
    action: 'upsertEntity', collection: 'metrics',
    entity: { ...item, clientId: result.clientId, month: result.month, channel: result.channel, note: result.note, values: metricValues }
  });
  state.analyticsChannel = result.channel;
  render();
  toast('Analytics salvate.');
}
async function editClient(item = {}) {
  const result = await openModal(item.id ? 'Modifica cliente' : 'Nuovo cliente', [
    { name: 'name', label: 'Nome azienda', required: true, wide: true },
    { name: 'monthlyFee', label: 'Canone mensile €', type: 'number', min: 0, step: '0.01' },
    { name: 'notes', label: 'Note interne agenzia', type: 'textarea', wide: true }
  ], item);
  if (!result) return;
  const response = await mutate({ action: item.id ? 'updateClient' : 'createClient', id: item.id, ...result });
  if (response.client) state.selectedClientId = response.client.id;
  render();
  toast('Cliente salvato.');
}
async function showGeneratedCode(client) {
  if (!confirm(`Generare un nuovo codice per ${client.name}? Il codice precedente smetterà subito di funzionare.`)) return;
  const result = await mutate({ action: 'regenerateCode', id: client.id });
  $('#modalTitle').textContent = `Codice per ${client.name}`;
  $('#modalForm').innerHTML = `
    <p class="muted">Copia questo codice e consegnalo solo al cliente. Per sicurezza non verrà mostrato di nuovo: se lo perdi, rigeneralo.</p>
    <div class="code-box">${esc(result.code)}</div>
    <div class="form-actions"><button class="primary" type="button" data-action="close-modal">Ho copiato il codice</button></div>`;
  $('#modalBackdrop').classList.remove('hidden');
  modalSubmit = null;
}

function setLoginTab(role) {
  const agency = role === 'agency';
  $('#agencyTab').classList.toggle('active', agency);
  $('#clientTab').classList.toggle('active', !agency);
  $('#agencyTab').setAttribute('aria-selected', agency);
  $('#clientTab').setAttribute('aria-selected', !agency);
  $('#agencyLoginForm').classList.toggle('hidden', !agency);
  $('#clientLoginForm').classList.toggle('hidden', agency);
  $('#loginError').textContent = '';
}
$('#agencyTab').addEventListener('click', () => setLoginTab('agency'));
$('#clientTab').addEventListener('click', () => setLoginTab('client'));
$('#agencyLoginForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  try { await login('agency', $('#agencyPassword').value); }
  catch (error) { $('#loginError').textContent = error.message; }
});
$('#clientLoginForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  try { await login('client', $('#clientCode').value); }
  catch (error) { $('#loginError').textContent = error.message; }
});
$('#logoutButton').addEventListener('click', logout);
$('#refreshButton').addEventListener('click', async () => {
  try { await loadDashboard(); toast('Dati aggiornati.'); }
  catch (error) { toast(error.message); }
});
$('#menuButton').addEventListener('click', () => $('.sidebar').classList.toggle('open'));
$('#clientPicker').addEventListener('change', (event) => {
  state.selectedClientId = event.target.value;
  render();
});
$('#modalClose').addEventListener('click', () => closeModal());
$('#modalBackdrop').addEventListener('click', (event) => {
  if (event.target === event.currentTarget) closeModal();
});
$('#modalForm').addEventListener('submit', (event) => {
  event.preventDefault();
  closeModal(Object.fromEntries(new FormData(event.currentTarget).entries()));
});

document.addEventListener('click', async (event) => {
  const nav = event.target.closest('[data-section]');
  if (nav) {
    state.section = nav.dataset.section;
    $('.sidebar').classList.remove('open');
    render();
    return;
  }
  const analytics = event.target.closest('[data-analytics]');
  if (analytics) {
    state.analyticsChannel = analytics.dataset.analytics;
    render();
    return;
  }
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  try {
    button.disabled = true;
    if (action === 'close-modal') closeModal();
    else if (action === 'add-client') await editClient();
    else if (action === 'edit-client') await editClient(clients().find((item) => item.id === button.dataset.id));
    else if (action === 'select-client') {
      state.selectedClientId = button.dataset.id;
      state.section = 'overview';
      render();
    } else if (action === 'delete-client') {
      const client = clients().find((item) => item.id === button.dataset.id);
      if (confirm(`Eliminare ${client.name} e tutti i suoi dati dalla dashboard?`)) {
        await mutate({ action: 'deleteClient', id: client.id });
        toast('Cliente eliminato.');
      }
    } else if (action === 'regenerate-code') {
      await showGeneratedCode(clients().find((item) => item.id === button.dataset.id));
    } else if (action === 'add-entity') {
      await editEntity(button.dataset.collection, { clientId: state.selectedClientId });
    } else if (action === 'edit-entity') {
      const item = state.data[button.dataset.collection].find((entry) => entry.id === button.dataset.id);
      await editEntity(button.dataset.collection, item);
    } else if (action === 'delete-entity') {
      if (confirm('Eliminare questo elemento?')) {
        await mutate({ action: 'deleteEntity', collection: button.dataset.collection, id: button.dataset.id });
        toast('Elemento eliminato.');
      }
    } else if (action === 'approve-content') {
      await mutate({ action: 'decideContent', id: button.dataset.id, decision: 'approved', note: '' });
      toast('Contenuto approvato.');
    } else if (action === 'changes-content') {
      const result = await openModal('Richiedi modifiche', [
        { name: 'note', label: 'Cosa dobbiamo modificare?', type: 'textarea', required: true, wide: true }
      ], {}, 'Invia richiesta');
      if (result) {
        await mutate({ action: 'decideContent', id: button.dataset.id, decision: 'changes_requested', note: result.note });
        toast('Richiesta inviata a MC Agency.');
      }
    } else if (action === 'add-request') {
      if (isAgency()) {
        await editEntity('requests', { clientId: state.selectedClientId, createdBy: 'agency' });
      } else {
        const result = await openModal('Nuova richiesta', [
          { name: 'title', label: 'Titolo', required: true, wide: true },
          { name: 'message', label: 'Messaggio', type: 'textarea', required: true, wide: true }
        ], {}, 'Invia richiesta');
        if (result) {
          await mutate({ action: 'createRequest', ...result });
          toast('Richiesta inviata.');
        }
      }
    } else if (action === 'calendar-prev' || action === 'calendar-next') {
      const [year, month] = state.calendarMonth.split('-').map(Number);
      const date = new Date(Date.UTC(year, month - 1 + (action === 'calendar-next' ? 1 : -1), 1));
      state.calendarMonth = date.toISOString().slice(0, 7);
      render();
    }
  } catch (error) {
    toast(error.message);
  } finally {
    button.disabled = false;
  }
});

if (state.token) {
  loadDashboard().catch(() => logout());
}
