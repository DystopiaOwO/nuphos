import { AppError } from '@/lib/errors'

import { getSessionBypass } from './auto-mode/store'
import { BOT_AVATAR_BACKGROUNDS, BOT_AVATARS } from './bot-avatars'
import { createBot } from './bots'
import { agentConversations, getReadableConversation, setConversationArchived } from './db'
import { copyBotMemories } from './memory-slots'

import type { BotAvatar, BotAvatarBackground } from './bot-avatars'
import type { AgentConversation } from './db'

const isBotAvatar = (value: string | undefined): value is BotAvatar =>
  value !== undefined && (BOT_AVATARS as readonly string[]).includes(value)

const isBotAvatarBackground = (value: string | undefined): value is BotAvatarBackground =>
  value !== undefined &&
  value !== 'none' &&
  (BOT_AVATAR_BACKGROUNDS as readonly string[]).includes(value)

export type RebirthBotResult = {
  sessionId: string
  title: string
  avatar: string
  avatarBackground?: string
  public: boolean
  archivedSessionId: string
  copiedMemories: number
  summaryCarriedOver: boolean
}

function carriedFieldsOf(conversation: AgentConversation): Partial<AgentConversation> {
  return {
    ...(conversation.instructions !== undefined ? { instructions: conversation.instructions } : {}),
    ...(conversation.initialSessionConfig
      ? { initialSessionConfig: conversation.initialSessionConfig }
      : {}),
  }
}

/**
 * Rebirths a Bot by creating a same-name successor carrying its settings and
 * Bot-scoped memories (plus any compaction summary), then archiving the old Bot.
 */
export async function rebirthBot(
  userId: string,
  teamId: string,
  sourceSessionId: string,
): Promise<RebirthBotResult> {
  const conversation = await getReadableConversation(sourceSessionId, userId, teamId)

  if (!conversation || conversation.userId !== userId || conversation.kind === 'channel')
    throw new AppError(404, 'not_found', 'Bot not found')
  if (!conversation.avatar) throw new AppError(400, 'invalid_request', 'Only a Bot can be reborn')
  if (conversation.archivedAt)
    throw new AppError(400, 'invalid_request', 'Archived Bot cannot be reborn')

  const fullAccess = await getSessionBypass(sourceSessionId, userId).catch(() => true)
  const created = await createBot(userId, teamId, fullAccess, {
    source: { via: 'new_bot' },
    title: conversation.title,
    ...(isBotAvatar(conversation.avatar) ? { avatar: conversation.avatar } : {}),
    ...(isBotAvatarBackground(conversation.avatarBackground)
      ? { background: conversation.avatarBackground }
      : {}),
    public: Boolean(conversation.public),
    ...(conversation.metadata?.locale ? { locale: conversation.metadata.locale } : {}),
    ...(conversation.agentRuntime ? { agentRuntime: conversation.agentRuntime } : {}),
    ...(conversation.runtimeId ? { runtimeId: conversation.runtimeId } : {}),
    ...(conversation.runtimeLabel ? { runtimeLabel: conversation.runtimeLabel } : {}),
    ...(conversation.credentialAccess !== undefined
      ? { credentialAccess: conversation.credentialAccess }
      : {}),
  })

  const carried = carriedFieldsOf(conversation)

  if (Object.keys(carried).length > 0) {
    await agentConversations().updateOne({ sessionId: created.sessionId }, { $set: carried })
  }

  const { copiedMemories, summaryCarriedOver } = await copyBotMemories({
    userId,
    teamId,
    sourceSessionId,
    targetSessionId: created.sessionId,
    title: conversation.title,
    compactionSummary: conversation.compactionSummary,
  })

  await setConversationArchived(sourceSessionId, true, { source: 'user', userId })

  return {
    ...created,
    archivedSessionId: sourceSessionId,
    copiedMemories,
    summaryCarriedOver,
  }
}
