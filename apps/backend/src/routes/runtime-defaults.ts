import { Hono } from 'hono'

import { isOpenAbProvider } from '@/lib/claude-code-preview/runtime-provider'
import { sessionConfigPickSchema } from '@/lib/claude-code-preview/session-config-options'
import {
  compactRuntimeDefaults,
  listTeamRuntimeDefaults,
  TEAM_DEFAULT_PROVIDER_FALLBACK,
} from '@/lib/claude-code-preview/team-runtime-defaults'
import { AppError } from '@/lib/errors'
import { parseObjectId } from '@/lib/objectid'
import { zv } from '@/lib/validate'
import { requireTeamRole } from '@/middleware/auth'
import { teamRuntimeDefaults } from '@/models'

import type { TeamAuthVariables } from '@/middleware/auth'

/**
 * Team default model settings (`model`, `effort`, `fast`) per provider or for
 * the whole team (`*`). Applied when a new conversation or Bot starts without
 * an explicit pick.
 */
export const runtimeDefaultsRoutes = new Hono<{ Variables: TeamAuthVariables }>()

runtimeDefaultsRoutes.get('/', async (c) => {
  const defaults = await listTeamRuntimeDefaults(c.get('teamId'))

  return c.json({ defaults })
})

runtimeDefaultsRoutes.put(
  '/:provider',
  requireTeamRole('ADMINISTRATOR'),
  zv('json', sessionConfigPickSchema),
  async (c) => {
    const provider = c.req.param('provider')

    if (provider !== TEAM_DEFAULT_PROVIDER_FALLBACK && !isOpenAbProvider(provider))
      throw new AppError(400, 'invalid_request', `Unknown runtime provider: ${provider}`)
    const cleaned = compactRuntimeDefaults(c.req.valid('json'))
    const scope = { teamId: parseObjectId(c.get('teamId'), 'teamId'), provider }

    if (Object.keys(cleaned).length > 0) {
      await teamRuntimeDefaults().updateOne(
        scope,
        { $set: { defaults: cleaned, updatedAt: new Date(), updatedBy: c.get('userId') } },
        { upsert: true },
      )

      return c.json({ provider, defaults: cleaned })
    }
    await teamRuntimeDefaults().deleteOne(scope)

    return c.json({ provider, defaults: null })
  },
)
