import { api } from '../../api'
import { openInApp } from '../../app/workspace/openInApp'
import { receiveAgentAvatars } from '../../lib/agentAvatarChoices'
import { emptyNavigation, pageLocationForNavigation } from '../../lib/appRoutes'
import { announceChatArchived } from '../../lib/chatArchiveEvents'

import { createBotChannel } from './botChannel'

/** Rebirths a Bot, announces the old one archived, and opens the new Bot's chat. */
export async function rebirthBot(teamId: string, bot: string): Promise<void> {
  const startedAt = Date.now()
  const reborn = await api.agentRebirthBot(bot, teamId)

  receiveAgentAvatars([reborn], startedAt)
  announceChatArchived({ sessionId: bot, teamId })
  const chatId = await createBotChannel(teamId, reborn.sessionId)

  openInApp(
    pageLocationForNavigation(
      emptyNavigation({ kind: 'team', teamId }, 'team.agent', { agentSessionId: chatId }),
    ).href,
  )
}
