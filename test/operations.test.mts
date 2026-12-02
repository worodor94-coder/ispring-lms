import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ISpringClient } from '../src/client.mts'
import { tools, validateInput } from '../src/operations.mts'

const courseId = '00000000-0000-0000-0000-000000000001'
const fakeClient = (read: Function) => ({ origin: 'https://example.ispring.ru', read }) as unknown as ISpringClient

test('catalog continues after a page without matches and preserves continuation', async () => {
  const client = fakeClient((_op: string, params: URLSearchParams) => {
    assert.equal(params.get('pageSize'), '2')
    if (!params.has('pageToken')) return { contentItems: [{ title: 'Основы' }], nextPageToken: 'page2' }
    assert.equal(params.get('pageToken'), 'page2')
    return { contentItems: [{ title: 'Адаптация', description: 'Excluded field' }], nextPageToken: 'page3' }
  })
  const result = await tools.list_content.call(client, { query: 'адаптация', limit: 2 })
  assert.deepEqual(result, { rows: [{ title: 'Адаптация' }], nextCursor: 'page3', pagesScanned: 2 })
})

test('progress groups pages and uses the documented date bounds', async () => {
  const from = '2026-11-01T00:00:00+03:00'
  const client = fakeClient((_op: string, params: URLSearchParams) => {
    assert.equal(params.get('completionDate[startDate]'), from)
    assert.equal(params.get('courseIds'), courseId)
    return params.has('pageToken')
      ? { results: [{ completionStatus: 'completed' }, { completionStatus: 'failed' }] }
      : { results: [{ completionStatus: 'completed' }], nextPageToken: 'page2' }
  })
  const result = await tools.get_progress_report.call(client, { courseId, from })
  assert.deepEqual(result, { rows: [{ status: 'completed', count: 2 }, { status: 'failed', count: 1 }], nextCursor: null, complete: true, pagesScanned: 2, total: 3 })
})

test('module results preserve score and require a learner ID', async () => {
  assert.throws(() => validateInput(tools.get_module_results, { courseId }), /Missing userId/)
  const client = fakeClient((_op: string, params: URLSearchParams) => {
    assert.equal(params.get('userIds'), courseId)
    return { results: [{ awardedScore: 85, completionStatus: 'completed', discarded: true }] }
  })
  const result = await tools.get_module_results.call(client, { courseId, userId: courseId })
  assert.deepEqual(result, { rows: [{ awardedScore: 85, completionStatus: 'completed' }], nextCursor: null })
})

test('an unauthorized read refreshes the token once', async () => {
  let tokenCount = 0
  const request = (async (input: URL, init: RequestInit) => {
    assert.equal(init.redirect, 'error')
    if (input.pathname.endsWith('/token')) {
      assert.equal(input.host, 'example.ispring.ru')
      tokenCount++
      return Response.json({ access_token: 'token' + tokenCount, expires_in: 1800 })
    }
    assert.equal(input.host, 'api-learn.ispringlearn.ru')
    if ((init.headers as Record<string, string>).Authorization === 'Bearer token1') {
      return new Response(null, { status: 401 })
    }
    return Response.json({ contentItems: [] })
  }) as typeof fetch
  const client = new ISpringClient('https://example.ispring.ru', request, async () => ({ client_id: 'synthetic-id', client_secret: 'synthetic-secret' }))
  await client.read('content', new URLSearchParams())
  await client.read('content', new URLSearchParams())
  assert.equal(tokenCount, 2)
})
