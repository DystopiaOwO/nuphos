import { z } from 'zod'

import { rebirthBot } from '@/lib/agent/bot-rebirth'
import { AppError } from '@/lib/errors'

import { agent } from './router'
import { readTeamIdCandidate, resolveVerifiedTeamId } from './team-scope'

const rebirthBotBody = z.object({ teamId: z.string().optional() }).strict()

// Rebirths a Bot into a same-name successor carrying its settings and memories,
// then archives the old Bot.
agent.post('/conversations/:sessionId/rebirth', async (c) => {
  const body = rebirthBotBody.safeParse(await c.req.json().catch(() => ({})))

  if (!body.success) throw new AppError(400, 'invalid_request', 'Invalid rebirth request')
  const teamId = await resolveVerifiedTeamId(c, readTeamIdCandidate(c, body.data.teamId))

  if (!teamId) throw new AppError(403, 'forbidden', 'Workspace membership is required')

  return c.json(await rebirthBot(c.get('userId'), teamId, c.req.param('sessionId')), 201)
})
