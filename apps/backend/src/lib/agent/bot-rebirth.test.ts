import { beforeEach, expect, test } from 'bun:test'
import { ObjectId } from 'mongodb'

import { useAgentDb } from '@/lib/test/doubles/agent-db'
import { useConversationChatRoute } from '@/lib/test/doubles/conversation-chat-route'
import { useDb } from '@/lib/test/doubles/db'

import { rebirthBot } from './bot-rebirth'

import type { AgentConversation } from './db'
import type { AgentMemoryRecord } from './memory-native/types'

const teamId = 'aaaaaaaaaaaaaaaaaaaaaaaa'
const ownerId = 'bbbbbbbbbbbbbbbbbbbbbbbb'
const otherUserId = 'cccccccccccccccccccccccc'

let source: AgentConversation | null = null
let shells: Record<string, unknown>[] = []
let conversationUpdates: { filter: Record<string, unknown>; update: Record<string, unknown> }[] = []
let archivedCalls: { sessionId: string; archived: boolean; actor: Record<string, unknown> }[] = []
let memories: AgentMemoryRecord[] = []
let insertedMemories: AgentMemoryRecord[] = []

useConversationChatRoute({
  resolveNewConversationRuntime: async () => ({ agentRuntime: 'claude-code' }),
})

useAgentDb({
  credentialSourceOf: async () => null,
  getReadableConversation: async (sessionId, _userId, team) =>
    source && source.sessionId === sessionId && source.teamId === team ? source : null,
  upsertConversationShell: async (doc) => {
    shells.push(doc as Record<string, unknown>)

    return doc as unknown as AgentConversation
  },
  agentConversations: () =>
    ({
      updateOne: async (filter: Record<string, unknown>, update: Record<string, unknown>) => {
        conversationUpdates.push({ filter, update })

        return { modifiedCount: 1 }
      },
    }) as never,
  setConversationArchived: async (sessionId, archived, actor) => {
    archivedCalls.push({ sessionId, archived, actor: actor as Record<string, unknown> })

    return { sessionIds: [sessionId] }
  },
})

useDb({
  db: () => ({
    collection: (name: string) => {
      if (name === 'agent_memories') {
        return {
          find: (filter: Record<string, unknown>) => ({
            toArray: async () =>
              memories.filter(
                (row) =>
                  row.scope === filter.scope &&
                  row.ownerUserId === filter.ownerUserId &&
                  row.teamId === filter.teamId &&
                  row.restrictedToSessionId === filter.restrictedToSessionId &&
                  !row.disabledAt,
              ),
          }),
          findOne: async (filter: Record<string, unknown>) =>
            insertedMemories.find(
              (row) =>
                row.restrictedToSessionId === filter.restrictedToSessionId &&
                row.textHash === filter.textHash,
            ) ?? null,
          insertOne: async (doc: AgentMemoryRecord) => {
            insertedMemories.push(doc)

            return { insertedId: doc._id }
          },
        }
      }

      // auto-mode store
      return {
        findOne: async () => ({ bypassEnabled: false }),
        updateOne: async () => ({ modifiedCount: 1 }),
      }
    },
  }),
})

const baseBot = (overrides: Partial<AgentConversation> = {}): AgentConversation => ({
  sessionId: 'old-bot-1',
  userId: ownerId,
  teamId,
  title: 'Helper Bot',
  avatar: '07-ada',
  avatarBackground: 'peach',
  public: true,
  instructions: 'Be concise and helpful.',
  firstMessage: '',
  messageCount: 12,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  lastActiveAt: new Date('2026-01-02T00:00:00.000Z'),
  agentRuntime: 'claude-code',
  runtimeId: 'rt-1',
  runtimeLabel: 'Primary runtime',
  initialSessionConfig: { model: 'sonnet', effort: 'medium' },
  credentialAccess: {
    awsRoleIds: [],
    gcpServiceAccountIds: [],
    linodeAccountIds: [],
    hetznerAccountIds: [],
    betterStackIntegrationIds: [],
    uptimeKumaInstanceIds: [],
    jiraSiteIds: [],
    asanaAccountIds: [],
    tailscaleClientIds: [],
    zeaburIds: [],
    vantaIntegrationIds: [],
    secureframeIntegrationIds: [],
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedBy: ownerId,
  },
  metadata: { locale: 'zh-TW' },
  ...overrides,
})

beforeEach(() => {
  source = baseBot()
  shells = []
  conversationUpdates = []
  archivedCalls = []
  memories = []
  insertedMemories = []
})

test('creates a same-name successor carrying settings, memories, and summary, then archives the old Bot', async () => {
  source = baseBot({
    compactionSummary: 'Worked on DEV-228 rebirth endpoint design.',
  })
  memories = [
    {
      _id: new ObjectId(),
      scope: 'personal',
      ownerUserId: ownerId,
      teamId,
      type: 'fact',
      text: 'Prefer pnpm over npm.',
      categories: ['preference'],
      title: 'Package manager',
      keywords: ['pnpm'],
      source: 'save_memory',
      conversationId: 'old-bot-1',
      restrictedToSessionId: 'old-bot-1',
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      _id: new ObjectId(),
      scope: 'personal',
      ownerUserId: ownerId,
      teamId,
      type: 'fact',
      text: 'Removed fact should not be copied.',
      categories: [],
      source: 'save_memory',
      conversationId: 'old-bot-1',
      restrictedToSessionId: 'old-bot-1',
      disabledAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ]

  const result = await rebirthBot(ownerId, teamId, 'old-bot-1')

  expect(result.sessionId).not.toBe('old-bot-1')
  expect(result.title).toBe('Helper Bot')
  expect(result.avatar).toBe('07-ada')
  expect(result.avatarBackground).toBe('peach')
  expect(result.public).toBe(true)
  expect(result.archivedSessionId).toBe('old-bot-1')
  expect(result.copiedMemories).toBe(1)
  expect(result.summaryCarriedOver).toBe(true)

  expect(shells).toHaveLength(1)
  expect(shells[0]).toMatchObject({
    sessionId: result.sessionId,
    userId: ownerId,
    teamId,
    title: 'Helper Bot',
    agentRuntime: 'claude-code',
    runtimeId: 'rt-1',
    runtimeLabel: 'Primary runtime',
    locale: 'zh-TW',
  })

  expect(conversationUpdates).toHaveLength(1)
  expect(conversationUpdates[0]).toEqual({
    filter: { sessionId: result.sessionId },
    update: {
      $set: {
        instructions: 'Be concise and helpful.',
        initialSessionConfig: { model: 'sonnet', effort: 'medium' },
      },
    },
  })

  expect(insertedMemories).toHaveLength(2)
  expect(insertedMemories[0]).toMatchObject({
    scope: 'personal',
    ownerUserId: ownerId,
    teamId,
    type: 'fact',
    text: 'Prefer pnpm over npm.',
    title: 'Package manager',
    keywords: ['pnpm'],
    conversationId: result.sessionId,
    restrictedToSessionId: result.sessionId,
  })
  expect(insertedMemories[1]).toMatchObject({
    scope: 'personal',
    ownerUserId: ownerId,
    teamId,
    type: 'episode',
    title: 'Rebirth summary from "Helper Bot"',
    text: 'Worked on DEV-228 rebirth endpoint design.',
    conversationId: result.sessionId,
    restrictedToSessionId: result.sessionId,
  })

  expect(archivedCalls).toEqual([
    {
      sessionId: 'old-bot-1',
      archived: true,
      actor: { source: 'user', userId: ownerId },
    },
  ])
})

test('rejects non-owners, channels, missing Bots, tasks, and archived Bots', async () => {
  await expect(rebirthBot(otherUserId, teamId, 'old-bot-1')).rejects.toMatchObject({ status: 404 })

  source = baseBot({ kind: 'channel' })
  await expect(rebirthBot(ownerId, teamId, 'old-bot-1')).rejects.toMatchObject({ status: 404 })

  source = baseBot({ avatar: undefined })
  await expect(rebirthBot(ownerId, teamId, 'old-bot-1')).rejects.toMatchObject({ status: 400 })

  source = baseBot({ archivedAt: new Date() })
  await expect(rebirthBot(ownerId, teamId, 'old-bot-1')).rejects.toMatchObject({ status: 400 })

  source = null
  await expect(rebirthBot(ownerId, teamId, 'old-bot-1')).rejects.toMatchObject({ status: 404 })

  expect(shells).toHaveLength(0)
  expect(archivedCalls).toHaveLength(0)
})
