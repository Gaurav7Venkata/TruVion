import assert from 'node:assert/strict'
import test from 'node:test'
import {
  assertTrustedBackendUrl,
  getAuthorizedHeadersForUrl,
  isTrustedBackendUrl,
  resolveSafeBackendUrl,
} from './backend-url.ts'

test('production trusts only exact NEXT_PUBLIC_TRUVION_API_URL origin', async () => {
  const configured = 'https://api.truvion.example.com'
  assert.equal(isTrustedBackendUrl('https://api.truvion.example.com', configured, true), true)
  assert.equal(isTrustedBackendUrl('https://api.truvion.example.com/', configured, true), true)
  assert.equal(isTrustedBackendUrl('https://evil.example.com', configured, true), false)
  assert.equal(isTrustedBackendUrl('http://localhost:8000', configured, true), false)

  assert.equal(resolveSafeBackendUrl('https://evil.example.com', configured, true), configured)
  assert.equal(resolveSafeBackendUrl('', configured, true), configured)
})

test('trusted backend receives Bearer token while untrusted origin never receives token', async () => {
  const configured = 'https://api.truvion.example.com'
  let tokenCalls = 0
  const getToken = async () => {
    tokenCalls += 1
    return 'test-access-token'
  }

  const headers = await getAuthorizedHeadersForUrl(configured, getToken, configured, true)
  assert.deepEqual(headers, { Authorization: 'Bearer test-access-token' })
  assert.equal(tokenCalls, 1)

  await assert.rejects(
    () => getAuthorizedHeadersForUrl('https://evil.example.com', getToken, configured, true),
    /untrusted backend URL/i,
  )
  assert.equal(tokenCalls, 1, 'token getter must not be invoked for untrusted origins')
})

test('development allows localhost and configured backend while blocking third-party origins', async () => {
  const configured = 'http://127.0.0.1:8000'
  assert.equal(isTrustedBackendUrl('http://localhost:8000', configured, false), true)
  assert.equal(isTrustedBackendUrl('http://127.0.0.1:8000', configured, false), true)
  assert.equal(isTrustedBackendUrl('https://attacker.example.com', configured, false), false)

  assert.equal(assertTrustedBackendUrl('http://localhost:8000/', configured, false), 'http://localhost:8000')
  const headers = await getAuthorizedHeadersForUrl(
    'http://localhost:8000',
    async () => 'dev-token',
    configured,
    false,
  )
  assert.deepEqual(headers, { Authorization: 'Bearer dev-token' })
})
