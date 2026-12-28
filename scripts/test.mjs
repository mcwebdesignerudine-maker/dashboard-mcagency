import assert from 'node:assert/strict';
import { createHandler } from '../src/api.mjs';

class MockStore {
  constructor() { this.value = null; this.etag = null; }
  async getWithMetadata() {
    if (!this.value) return null;
    return { data: structuredClone(this.value), etag: this.etag };
  }
  async setJSON(_key, value, options = {}) {
    if (options.onlyIfNew && this.value) return { modified: false, etag: this.etag };
    if (options.onlyIfMatch && options.onlyIfMatch !== this.etag) return { modified: false, etag: this.etag };
    this.value = structuredClone(value);
    this.etag = `etag-${Math.random()}`;
    return { modified: true, etag: this.etag };
  }
}

const store = new MockStore();
const handler = createHandler({
  getStoreImpl: () => store,
  env: { AGENCY_PASSWORD: 'password-agenzia-test', AUTH_SECRET: 'segreto-test-lungo-almeno-trentadue-caratteri' }
});
async function call(method, path, body, token) {
  const response = await handler({
    httpMethod: method,
    path,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: response.statusCode, body: JSON.parse(response.body) };
}

const missingConfig = createHandler({ getStoreImpl: () => store, env: {} });
const missing = await missingConfig({ httpMethod: 'GET', path: '/api/bootstrap', headers: {} });
assert.equal(missing.statusCode, 503);

const agencyLogin = await call('POST', '/api/login/agency', { password: 'password-agenzia-test' });
assert.equal(agencyLogin.status, 200);
const agencyToken = agencyLogin.body.token;

const bootstrap = await call('GET', '/api/bootstrap', null, agencyToken);
assert.equal(bootstrap.status, 200);
assert.equal(bootstrap.body.data.clients[0].name, 'Di Gaspero');
assert.equal(bootstrap.body.data.clients[0].monthlyFee, 900);
assert.equal(bootstrap.body.data.metrics.length, 0);
assert.equal('accessCodeHash' in bootstrap.body.data.clients[0], false);

const codeResult = await call('POST', '/api/mutate', {
  action: 'regenerateCode', id: 'client_digaspero'
}, agencyToken);
assert.equal(codeResult.status, 200);
assert.match(codeResult.body.code, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);

const clientLogin = await call('POST', '/api/login/client', { code: codeResult.body.code });
assert.equal(clientLogin.status, 200);
const clientToken = clientLogin.body.token;

const secondClient = await call('POST', '/api/mutate', {
  action: 'createClient', name: 'Cliente Riservato', monthlyFee: 500, notes: 'non deve vederlo Di Gaspero'
}, agencyToken);
assert.equal(secondClient.status, 200);

const clientBootstrap = await call('GET', '/api/bootstrap', null, clientToken);
assert.equal(clientBootstrap.body.data.clients.length, 1);
assert.equal(clientBootstrap.body.data.clients[0].name, 'Di Gaspero');
assert.equal(clientBootstrap.body.data.clients[0].notes, '');

const forbidden = await call('POST', '/api/mutate', {
  action: 'createClient', name: 'Non autorizzato', monthlyFee: 1
}, clientToken);
assert.equal(forbidden.status, 403);

const content = await call('POST', '/api/mutate', {
  action: 'upsertEntity', collection: 'contents',
  entity: {
    clientId: 'client_digaspero', title: 'Reel prova', type: 'reel',
    scheduledDate: '2027-01-10', caption: 'Test', status: 'waiting_approval'
  }
}, agencyToken);
assert.equal(content.status, 200);
const decision = await call('POST', '/api/mutate', {
  action: 'decideContent', id: content.body.entity.id, decision: 'approved', note: ''
}, clientToken);
assert.equal(decision.status, 200);
assert.equal(decision.body.entity.status, 'approved');

const metric = await call('POST', '/api/mutate', {
  action: 'upsertEntity', collection: 'metrics',
  entity: {
    clientId: 'client_digaspero', month: '2027-01', channel: 'ads',
    values: { spend: 100, impressions: 10000, clicks: 250, results: 20 }
  }
}, agencyToken);
assert.equal(metric.status, 200);
assert.equal(metric.body.entity.values.clicks, 250);

const request = await call('POST', '/api/mutate', {
  action: 'createRequest', title: 'Nuova pagina', message: 'Vorremmo una pagina eventi.'
}, clientToken);
assert.equal(request.status, 200);
assert.equal(request.body.entity.clientId, 'client_digaspero');

console.log('Test backend superati: configurazione, login, seed, codice cliente, isolamento dati, approvazione, analytics e richieste.');
