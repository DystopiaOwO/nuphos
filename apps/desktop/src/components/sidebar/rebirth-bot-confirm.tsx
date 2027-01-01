import { RefreshCw } from 'lucide-react'
import { useState } from 'react'

import { t } from '../../i18n'
import { RebirthBotModal } from '../channels/BotDetailsCard'
import { listedConversation } from '../channels/channelShared'
import { rebirthBot } from '../channels/rebirthBot'
import { toast } from '../ui/toast'

import type { Item } from './types'

type RebirthBotTarget = { botId: string; title: string }

/** A Bot row's "Rebirth Bot" action, shown only for the Bot's unarchived owner. */
export function rebirthBotMenuItems(
  item: Item,
  teamId: string,
  botId: string,
  confirm: (target: RebirthBotTarget) => void,
) {
  const listed = listedConversation(teamId, botId)

  if (item.readOnlyChat || listed?.archivedAt) return []
  if (item.botChannelOf && listed?.isOwner === false) return []

  return [
    {
      key: 'rebirth',
      label: t('Rebirth Bot'),
      icon: RefreshCw,
      onSelect: () => confirm({ botId, title: item.label }),
    },
  ]
}

/** Confirmation modal for rebirthing a Bot from the sidebar context menu. */
export function useRebirthBotConfirm(teamId: string) {
  const [target, setTarget] = useState<RebirthBotTarget | null>(null)
  const [busy, setBusy] = useState(false)

  async function onConfirm() {
    if (!target || busy) return
    setBusy(true)
    try {
      await rebirthBot(teamId, target.botId)
      setTarget(null)
    } catch (error) {
      toast.apiError(t('Could not rebirth Bot'), error)
    } finally {
      setBusy(false)
    }
  }

  return {
    confirm: setTarget,
    dialog: target && (
      <RebirthBotModal
        title={target.title}
        busy={busy}
        onCancel={() => setTarget(null)}
        onConfirm={() => void onConfirm()}
      />
    ),
  }
}
