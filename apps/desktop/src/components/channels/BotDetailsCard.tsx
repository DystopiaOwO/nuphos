import { clsx } from 'clsx'
import { Loader2, Monitor, Pencil, RefreshCw, X } from 'lucide-react'
import { useState } from 'react'

import { api } from '../../api'
import { openInApp } from '../../app/workspace/openInApp'
import { openSessionDesktop } from '../../app/workspace/openSessionDesktop'
import { t } from '../../i18n'
import { receiveAgentAvatars } from '../../lib/agentAvatarChoices'
import { emptyNavigation, pageLocationForNavigation } from '../../lib/appRoutes'
import { announceChatArchived } from '../../lib/chatArchiveEvents'
import { AgentAvatar } from '../agent/AgentAvatar'
import { EditBotDialog } from '../agent/EditBotDialog'
import { AgentProviderIcon } from '../agent/panel/icons'
import { sectionClass } from '../agent/summary/ChatSummaryRows'
import { Modal } from '../Modal'
import { Button } from '../ui/button'
import { IconButton } from '../ui/icon-button'
import { toast } from '../ui/toast'

import { createBotChannel } from './botChannel'

import type { AgentFace } from '../../api/agent-types'
import type { RuntimeControl } from '../agent/panel/RuntimeSelector'

function RebirthBotModal({
  title,
  busy,
  onCancel,
  onConfirm,
}: {
  title: string
  busy: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <Modal
      open
      title={t('Rebirth Bot')}
      description={t(
        'Create a new Bot named {name} carrying over its settings and memories, then archive the current Bot.',
        { name: title },
      )}
      width={420}
      onClose={() => {
        if (!busy) onCancel()
      }}
      footer={
        <div className="flex items-center justify-end gap-2 px-5 py-3">
          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={onCancel}>
            {t('Cancel')}
          </Button>
          <Button type="button" size="sm" disabled={busy} onClick={onConfirm}>
            {busy && <Loader2 aria-hidden className="size-3.5 animate-spin" />}
            {t('Rebirth')}
          </Button>
        </div>
      }
    >
      <p className="px-5 pb-4 text-[13px] text-secondary">
        {t(
          'The new Bot starts with a fresh context window while keeping its instructions, runtime, model settings, and Bot-scoped memories.',
        )}
      </p>
    </Modal>
  )
}

/** The Bot itself, first in its chat's details: who it is, and its Task and Desktop. */
export function BotDetailsCard({
  teamId,
  bot,
  title,
  agent,
  loading = false,
  owned,
  onOpenTask,
  canOpenDesktop,
  onEdited,
  onEditTrigger,
  runtime,
  onClose,
}: {
  teamId: string
  bot: string
  title: string
  agent?: AgentFace
  loading?: boolean
  owned: boolean
  onOpenTask?: () => void
  canOpenDesktop: boolean
  onEdited: () => void
  /** Starts this message to the Bot in the chat's composer. */
  onEditTrigger?: (message: string) => void
  /** The owner's control of the Bot's runtime, changed in Edit Bot. */
  runtime?: RuntimeControl
  /** Hides the details; the chat's heading opens them again. */
  onClose?: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [confirmRebirth, setConfirmRebirth] = useState(false)
  const [rebirthing, setRebirthing] = useState(false)

  async function rebirth() {
    if (rebirthing) return
    setRebirthing(true)
    try {
      const startedAt = Date.now()
      const reborn = await api.agentRebirthBot(bot, teamId)

      receiveAgentAvatars([reborn], startedAt)
      announceChatArchived({ sessionId: bot, teamId })
      const chatId = await createBotChannel(teamId, reborn.sessionId)

      setConfirmRebirth(false)
      openInApp(
        pageLocationForNavigation(
          emptyNavigation({ kind: 'team', teamId }, 'team.agent', { agentSessionId: chatId }),
        ).href,
      )
    } catch (error) {
      toast.apiError(t('Could not rebirth Bot'), error)
    } finally {
      setRebirthing(false)
    }
  }

  if (loading)
    return (
      <section
        aria-busy="true"
        className={clsx(sectionClass, 'flex flex-col items-center gap-3 pt-5')}
      >
        <span className="size-14 rounded-full bg-state-hover" />
        <span className="h-4 w-24 rounded bg-state-hover" />
      </section>
    )

  return (
    <section
      aria-label={title}
      className={clsx(sectionClass, 'relative flex flex-col items-center pt-5 text-center')}
    >
      {(owned || onClose) && (
        <div className="absolute top-2 right-2 flex items-center gap-0.5">
          {owned && (
            <>
              <IconButton
                label={t('Rebirth Bot')}
                icon={<RefreshCw />}
                onClick={() => setConfirmRebirth(true)}
              />
              <IconButton
                label={t('Edit Bot')}
                icon={<Pencil />}
                onClick={() => setEditing(true)}
              />
            </>
          )}
          {onClose && (
            <IconButton label={t('Close')} shortcut="mod+i" icon={<X />} onClick={onClose} />
          )}
        </div>
      )}
      <AgentAvatar agentId={bot} avatar={agent?.avatar} provider={agent?.provider} size={56} />
      <p className="mt-2.5 max-w-full truncate px-16 text-[15px] font-semibold text-main">
        {title}
      </p>
      {(onOpenTask !== undefined || canOpenDesktop) && (
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {onOpenTask && (
            <Button variant="secondary" size="sm" title={t('Open session')} onClick={onOpenTask}>
              <AgentProviderIcon provider={agent?.provider} className="size-3.5" />
              {t('Task')}
            </Button>
          )}
          {canOpenDesktop && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                openSessionDesktop(teamId, bot, api.openSessionDesktop).catch((error: unknown) =>
                  toast.apiError(t('Could not open the desktop'), error),
                )
              }}
            >
              <Monitor className="size-3.5" />
              {t('Desktop')}
            </Button>
          )}
        </div>
      )}
      {editing && (
        <EditBotDialog
          sessionId={bot}
          teamId={teamId}
          title={title}
          onEditTrigger={onEditTrigger}
          runtime={runtime}
          onClose={() => {
            setEditing(false)
            onEdited()
          }}
        />
      )}
      {confirmRebirth && (
        <RebirthBotModal
          title={title}
          busy={rebirthing}
          onCancel={() => setConfirmRebirth(false)}
          onConfirm={() => void rebirth()}
        />
      )}
    </section>
  )
}
