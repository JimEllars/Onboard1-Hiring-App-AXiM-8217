import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { onRequestPost as checkrOnRequestPost } from '../checkr-webhook.js';
import { onRequestPost as calOnRequestPost } from '../cal-webhook.js';

const signHmac = (key, body) => createHmac('sha256', key).update(body).digest('hex');

const makePost = (path, body, headers = {}) =>
  new Request(`https://app.test${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body
  });

describe('checkr-webhook authentication', () => {
  const body = JSON.stringify({ type: 'noop' });

  it('rejects HMAC signed with literal "undefined" when AXIM_SERVICE_KEY is set and CHECKR_WEBHOOK_SECRET is unset', async () => {
    const forgedSig = signHmac('undefined', body);
    const request = makePost('/api/checkr-webhook', body, {
      'X-Checkr-Signature': forgedSig
    });

    const response = await checkrOnRequestPost({
      request,
      env: { AXIM_SERVICE_KEY: 'valid-axim-key' }
    });

    assert.notEqual(response.status, 200);
    assert.equal(response.status, 500);
    const json = await response.json();
    assert.equal(json.error?.code, 'CONFIG_ERROR');
  });

  it('returns 500 when neither CHECKR_WEBHOOK_SECRET nor AXIM_SERVICE_KEY is set', async () => {
    const request = makePost('/api/checkr-webhook', body, {
      'X-Checkr-Signature': signHmac('any-secret', body)
    });

    const response = await checkrOnRequestPost({ request, env: {} });
    assert.equal(response.status, 500);
    const json = await response.json();
    assert.equal(json.error?.code, 'CONFIG_ERROR');
  });

  it('returns 200 for a valid X-Checkr-Signature', async () => {
    const secret = 'checkr-test-secret';
    const request = makePost('/api/checkr-webhook', body, {
      'X-Checkr-Signature': signHmac(secret, body)
    });

    const response = await checkrOnRequestPost({
      request,
      env: { CHECKR_WEBHOOK_SECRET: secret }
    });
    assert.equal(response.status, 200);
  });

  it('returns 401 for an invalid X-Checkr-Signature', async () => {
    const request = makePost('/api/checkr-webhook', body, {
      'X-Checkr-Signature': signHmac('wrong-secret', body)
    });

    const response = await checkrOnRequestPost({
      request,
      env: { CHECKR_WEBHOOK_SECRET: 'checkr-test-secret' }
    });
    assert.equal(response.status, 401);
  });

  it('returns 200 for a valid X-AXiM-Service-Key', async () => {
    const serviceKey = 'valid-axim-key';
    const request = makePost('/api/checkr-webhook', body, {
      'X-AXiM-Service-Key': serviceKey
    });

    const response = await checkrOnRequestPost({
      request,
      env: { AXIM_SERVICE_KEY: serviceKey }
    });
    assert.equal(response.status, 200);
  });
});

describe('cal-webhook authentication', () => {
  const body = JSON.stringify({ triggerEvent: 'NOOP' });

  it('returns 500 when CALCOM_WEBHOOK_SECRET is missing', async () => {
    const request = makePost('/api/cal-webhook', body, {
      'x-cal-signature-256': signHmac('any-secret', body)
    });

    const response = await calOnRequestPost({ request, env: {} });
    assert.equal(response.status, 500);
    const json = await response.json();
    assert.equal(json.error?.code, 'CONFIG_ERROR');
  });

  it('returns 200 for a valid x-cal-signature-256', async () => {
    const secret = 'cal-test-secret';
    const request = makePost('/api/cal-webhook', body, {
      'x-cal-signature-256': signHmac(secret, body)
    });

    const response = await calOnRequestPost({
      request,
      env: { CALCOM_WEBHOOK_SECRET: secret }
    });
    assert.equal(response.status, 200);
  });

  it('returns 401 for an invalid x-cal-signature-256', async () => {
    const request = makePost('/api/cal-webhook', body, {
      'x-cal-signature-256': signHmac('wrong-secret', body)
    });

    const response = await calOnRequestPost({
      request,
      env: { CALCOM_WEBHOOK_SECRET: 'cal-test-secret' }
    });
    assert.equal(response.status, 401);
  });
});
