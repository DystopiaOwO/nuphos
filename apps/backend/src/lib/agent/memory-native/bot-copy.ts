import { logError } from '@/lib/observability'

import { agentMemories, createMemoryRecord, LIVE_RECORD_FILTER } from './store'

const MAX_CARRIED_SUMMARY_CHARS = 8000

export type CopyNativeBotMemoriesInput = {
  userId: string
  teamId: string
  sourceSessionId: string
  targetSessionId: string
  title: string
  compactionSummary?: string
}

/**
 * Copies a Bot's live session-restricted personal memories (plus any compaction
 * summary as an episode memory) to its reborn successor.
 */
export async function copyNativeBotMemories({
  userId,
  teamId,
  sourceSessionId,
  targetSessionId,
  title,
  compactionSummary,
}: CopyNativeBotMemoriesInput): Promise<{ copiedMemories: number; summaryCarriedOver: boolean }> {
  const rows = await agentMemories()
    .find({
      scope: 'personal',
      ownerUserId: userId,
      teamId,
      restrictedToSessionId: sourceSessionId,
      ...LIVE_RECORD_FILTER,
    })
    .toArray()

  let copiedMemories = 0

  for (const row of rows) {
    try {
      const result = await createMemoryRecord({
        scope: 'personal',
        ownerUserId: userId,
        teamId,
        type: row.type,
        text: row.text,
        categories: row.categories,
        ...(row.title ? { title: row.title } : {}),
        ...(row.keywords?.length ? { keywords: row.keywords } : {}),
        source: 'save_memory',
        conversationId: targetSessionId,
        restrictedToSessionId: targetSessionId,
      })

      if (result.ok) copiedMemories += 1
    } catch (error) {
      logError('agent.bot_rebirth.memory_copy_failed', error, {
        source_session_id: sourceSessionId,
        target_session_id: targetSessionId,
      })
    }
  }

  let summaryCarriedOver = false
  const trimmedSummary = compactionSummary?.trim()

  if (trimmedSummary) {
    try {
      const text =
        trimmedSummary.length > MAX_CARRIED_SUMMARY_CHARS
          ? trimmedSummary.slice(0, MAX_CARRIED_SUMMARY_CHARS)
          : trimmedSummary
      const result = await createMemoryRecord({
        scope: 'personal',
        ownerUserId: userId,
        teamId,
        type: 'episode',
        title: `Rebirth summary from "${title}"`,
        text,
        categories: ['rebirth-summary'],
        source: 'save_memory',
        conversationId: targetSessionId,
        restrictedToSessionId: targetSessionId,
      })

      summaryCarriedOver = result.ok
    } catch (error) {
      logError('agent.bot_rebirth.summary_copy_failed', error, {
        source_session_id: sourceSessionId,
        target_session_id: targetSessionId,
      })
    }
  }

  return { copiedMemories, summaryCarriedOver }
}
