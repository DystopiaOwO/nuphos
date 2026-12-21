import { ObjectId } from 'mongodb'

import { teamRuntimeDefaults } from '@/models'

import type { RuntimeDefaults } from './openab-acp-session'

/** Provider key for the team-wide default applied when a provider has no override. */
export const TEAM_DEFAULT_PROVIDER_FALLBACK = '*'

/** Remove empty/undefined entries so callers only pass real settings downstream. */
export function compactRuntimeDefaults(defaults?: RuntimeDefaults): RuntimeDefaults {
  if (!defaults) return {}
  const out: RuntimeDefaults = {}

  if (defaults.model?.trim()) out.model = defaults.model.trim()
  if (defaults.effort?.trim()) out.effort = defaults.effort.trim()
  if (defaults.fast?.trim()) out.fast = defaults.fast.trim()

  return out
}

/** Merge team defaults underneath explicit per-conversation picks. */
export function mergeRuntimeDefaults(
  base?: RuntimeDefaults,
  override?: RuntimeDefaults,
): RuntimeDefaults {
  return {
    ...compactRuntimeDefaults(base),
    ...compactRuntimeDefaults(override),
  }
}

/**
 * Resolve the team's default model settings for a provider, falling back to
 * the team-wide (`*`) entry for any field not overridden on the provider.
 */
export async function resolveTeamRuntimeDefaults(
  teamId: string,
  provider?: string,
): Promise<RuntimeDefaults> {
  if (!ObjectId.isValid(teamId)) return {}
  const providers = provider
    ? [TEAM_DEFAULT_PROVIDER_FALLBACK, provider]
    : [TEAM_DEFAULT_PROVIDER_FALLBACK]
  const docs = await teamRuntimeDefaults()
    .find({ teamId: new ObjectId(teamId), provider: { $in: providers } })
    .toArray()
  const byProvider = new Map(docs.map((doc) => [doc.provider, doc.defaults]))

  return mergeRuntimeDefaults(
    byProvider.get(TEAM_DEFAULT_PROVIDER_FALLBACK),
    provider ? byProvider.get(provider) : undefined,
  )
}

/** List all saved default model settings for a team, keyed by provider (or `*`). */
export async function listTeamRuntimeDefaults(
  teamId: string,
): Promise<Record<string, RuntimeDefaults>> {
  const docs = await teamRuntimeDefaults()
    .find({ teamId: new ObjectId(teamId) })
    .toArray()

  return Object.fromEntries(docs.map((doc) => [doc.provider, compactRuntimeDefaults(doc.defaults)]))
}
