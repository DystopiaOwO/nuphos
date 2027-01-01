import { beforeEach, expect, test } from 'bun:test'
import { Hono } from 'hono'

import { AppError } from '@/lib/errors'
import { useModels } from '@/lib/test/doubles/models'
import { runtimeDefaultsRoutes } from '@/routes/runtime-defaults'

import type { TeamAuthVariables, VerifiedTeamId } from '@/middleware/auth'

const saved = new Map<string, { model?: string; effort?: string; fast?: string }>()
let role: TeamAuthVariables['teamRole'] = 'ADMINISTRATOR'

useModels({
  teamRuntimeDefaults: (() => ({
    find: () => ({
      toArray: () =>
        Promise.resolve(
          [...saved.entries()].map(([provider, defaults]) => ({ provider, defaults })),
        ),
    }),
    updateOne: (
      { provider }: { provider: string },
      { $set }: { $set: { defaults: { model?: string; effort?: string; fast?: string } } },
    ) => {
      saved.set(provider, $set.defaults)

      return Promise.resolve()
    },
    deleteOne: ({ provider }: { provider: string }) => {
      saved.delete(provider)

      return Promise.resolve()
    },
  })) as never,
})

const TEAM = '650000000000000000000001'
const app = new Hono<{ Variables: TeamAuthVariables }>()

app.use('*', async (c, next) => {
  c.set('teamId', TEAM as VerifiedTeamId)
  c.set('userId', 'user-1')
  c.set('teamRole', role)
  await next()
})
app.onError((err, c) =>
  err instanceof AppError ? c.json({ error: err.code }, err.status) : c.json({}, 500),
)
app.route('/', runtimeDefaultsRoutes)

beforeEach(() => {
  saved.clear()
  role = 'ADMINISTRATOR'
})

test('admin can save, read, and clear provider default model settings', async () => {
  const put = await app.request('/antigravity', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'gemini-helium', effort: 'medium' }),
  })

  expect(put.status).toBe(200)
  expect(await put.json()).toEqual({
    provider: 'antigravity',
    defaults: { model: 'gemini-helium', effort: 'medium' },
  })

  const get = await app.request('/')

  expect(get.status).toBe(200)
  expect(await get.json()).toEqual({
    defaults: { antigravity: { model: 'gemini-helium', effort: 'medium' } },
  })

  const clear = await app.request('/antigravity', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({}),
  })

  expect(clear.status).toBe(200)
  expect(await clear.json()).toEqual({ provider: 'antigravity', defaults: null })
  expect(saved.size).toBe(0)
})

test('rejects unknown provider and non-admin writes', async () => {
  const bad = await app.request('/unknown-provider', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'x' }),
  })

  expect(bad.status).toBe(400)

  role = 'EDITOR'
  const denied = await app.request('/antigravity', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'gemini-helium' }),
  })

  expect(denied.status).toBe(403)
})
