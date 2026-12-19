import { beforeEach, expect, test } from 'bun:test'
import { ObjectId } from 'mongodb'

import { useModels } from '@/lib/test/doubles/models'

import {
  compactRuntimeDefaults,
  listTeamRuntimeDefaults,
  mergeRuntimeDefaults,
  resolveTeamRuntimeDefaults,
} from './team-runtime-defaults'

type Row = {
  teamId: ObjectId
  provider: string
  defaults: { model?: string; effort?: string; fast?: string }
}

let rows: Row[] = []

useModels({
  teamRuntimeDefaults: (() => ({
    find: (query: { teamId: ObjectId; provider?: { $in: string[] } }) => ({
      toArray: () =>
        Promise.resolve(
          rows.filter(
            (row) =>
              row.teamId.equals(query.teamId) &&
              (!query.provider || query.provider.$in.includes(row.provider)),
          ),
        ),
    }),
  })) as never,
})

const TEAM = new ObjectId('650000000000000000000001')

beforeEach(() => {
  rows = []
})

test('compactRuntimeDefaults strips empty and whitespace values', () => {
  expect(compactRuntimeDefaults({ model: '  gemini-helium  ', effort: '   ', fast: 'on' })).toEqual(
    {
      model: 'gemini-helium',
      fast: 'on',
    },
  )
  expect(compactRuntimeDefaults()).toEqual({})
})

test('mergeRuntimeDefaults applies team defaults underneath explicit picks', () => {
  expect(
    mergeRuntimeDefaults({ model: 'gemini-helium', effort: 'medium' }, { effort: 'high' }),
  ).toEqual({
    model: 'gemini-helium',
    effort: 'high',
  })
  expect(mergeRuntimeDefaults({ model: 'gemini-helium', effort: 'medium' })).toEqual({
    model: 'gemini-helium',
    effort: 'medium',
  })
})

test('resolveTeamRuntimeDefaults merges wildcard fallback with provider override', async () => {
  rows = [
    { teamId: TEAM, provider: '*', defaults: { model: 'fallback-model', effort: 'low' } },
    { teamId: TEAM, provider: 'antigravity', defaults: { model: 'gemini-helium' } },
  ]
  expect(await resolveTeamRuntimeDefaults(TEAM.toHexString(), 'antigravity')).toEqual({
    model: 'gemini-helium',
    effort: 'low',
  })
  expect(await resolveTeamRuntimeDefaults(TEAM.toHexString(), 'codex')).toEqual({
    model: 'fallback-model',
    effort: 'low',
  })
})

test('resolveTeamRuntimeDefaults returns empty object for non-ObjectId team ids', async () => {
  expect(await resolveTeamRuntimeDefaults('team', 'antigravity')).toEqual({})
})

test('listTeamRuntimeDefaults returns saved entries keyed by provider', async () => {
  rows = [
    {
      teamId: TEAM,
      provider: 'antigravity',
      defaults: { model: 'gemini-helium', effort: 'medium' },
    },
  ]
  expect(await listTeamRuntimeDefaults(TEAM.toHexString())).toEqual({
    antigravity: { model: 'gemini-helium', effort: 'medium' },
  })
})
