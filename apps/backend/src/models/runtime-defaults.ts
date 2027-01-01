import { db } from '@/lib/db'

import type { Collection, ObjectId } from 'mongodb'

/**
 * Default model settings (`model`, `effort`, `fast`) applied to new
 * conversations and Bots when the caller does not pick one explicitly. One
 * document per provider (e.g. `antigravity`, `claude-code`, `codex`), or `'*'`
 * for the team-wide fallback.
 */
export type TeamRuntimeDefault = {
  _id: ObjectId
  teamId: ObjectId
  provider: string
  defaults: { model?: string; effort?: string; fast?: string }
  updatedAt: Date
  updatedBy: string
}

export const teamRuntimeDefaults = (): Collection<TeamRuntimeDefault> =>
  db().collection<TeamRuntimeDefault>('team_runtime_defaults')
