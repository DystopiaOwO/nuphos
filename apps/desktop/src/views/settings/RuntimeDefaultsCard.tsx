import { SlidersHorizontal as SlidersIcon } from 'lucide-react'
import { useEffect, useState } from 'react'

import { api } from '../../api'
import { Button } from '../../components/ui/button'
import { AppSelect } from '../../components/ui/select'
import { toast } from '../../components/ui/toast'
import { UiIcon } from '../../components/ui/ui-icon'
import { t } from '../../i18n'

import { AdminOnlyHint, Field } from './shared'
import { inputClasses } from './styles'

import type { AtlasTeam, RuntimeDefaultsConfig } from '../../types'
import type { FormEvent } from 'react'

const PROVIDER_OPTIONS = [
  { value: 'antigravity', label: 'Antigravity' },
  { value: 'claude-code', label: 'Claude Code' },
  { value: 'codex', label: 'Codex' },
  { value: 'grok', label: 'Grok Build' },
  { value: 'opencode', label: 'OpenCode' },
  { value: 'hermes', label: 'Hermes Agent' },
  { value: 'dsh', label: 'DeepSeek Harness' },
  { value: 'pi', label: 'Pi' },
] as const

const EFFORT_SUGGESTIONS = ['low', 'medium', 'high', 'xhigh'] as const

/** Team default model and thinking effort for new conversations and Bots. */
export function RuntimeDefaultsCard({ team }: { team: AtlasTeam }) {
  const isAdmin = team.role === 'ADMINISTRATOR'
  const [saved, setSaved] = useState<Record<string, RuntimeDefaultsConfig>>({})
  const [loadedTeamId, setLoadedTeamId] = useState<string | null>(null)
  const [provider, setProvider] = useState<string>('antigravity')
  const [draft, setDraft] = useState<{ provider: string; model: string; effort: string } | null>(
    null,
  )
  const [saving, setSaving] = useState(false)
  const loaded = loadedTeamId === team.id

  useEffect(() => {
    let active = true

    api
      .atlasGetRuntimeDefaults(team.id)
      .then((res) => {
        if (!active) return
        setSaved(res.defaults ?? {})
        setDraft(null)
        setLoadedTeamId(team.id)
      })
      .catch((err) => {
        if (!active) return
        setLoadedTeamId(team.id)
        toast.apiError(t('Could not load default model settings'), err)
      })

    return () => {
      active = false
    }
  }, [team.id])

  const current = saved[provider] ?? {}
  const model = draft?.provider === provider ? draft.model : (current.model ?? '')
  const effort = draft?.provider === provider ? draft.effort : (current.effort ?? '')
  const setModel = (value: string) => setDraft({ provider, model: value, effort })
  const setEffort = (value: string) => setDraft({ provider, model, effort: value })
  const trimmedModel = model.trim()
  const trimmedEffort = effort.trim()
  const dirty = trimmedModel !== (current.model ?? '') || trimmedEffort !== (current.effort ?? '')
  const providerOptions = [{ value: '*', label: t('All runtimes (fallback)') }, ...PROVIDER_OPTIONS]

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!isAdmin || saving) return
    setSaving(true)
    const next: RuntimeDefaultsConfig = {
      ...(trimmedModel ? { model: trimmedModel } : {}),
      ...(trimmedEffort ? { effort: trimmedEffort } : {}),
    }

    try {
      const res = await api.atlasPutRuntimeDefaults(team.id, provider, next)

      setSaved((prev) => {
        const copy = { ...prev }

        if (res.defaults) copy[provider] = res.defaults
        else delete copy[provider]

        return copy
      })
      setDraft(null)
      toast.success(res.defaults ? t('Default model updated') : t('Default model cleared'))
    } catch (err) {
      toast.apiError(t('Could not update default model settings'), err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-10">
      <div className="mb-4">
        <h2 className="text-[15px] font-semibold text-main">{t('Default model')}</h2>
        <p className="mt-1 text-[13px] text-tertiary">
          {t(
            'Applied automatically when a new conversation or Bot starts without an explicit model or effort. Leave fields blank to use the runtime default.',
          )}
        </p>
      </div>

      <form
        onSubmit={(e) => void save(e)}
        className="space-y-4 rounded-lg border border-line-control/70 bg-surface px-4 py-4"
      >
        <div className="flex items-center gap-2 text-[12.5px] font-medium text-secondary">
          <UiIcon size={14} icon={SlidersIcon} className="w-3.5 h-3.5 text-tertiary" />
          <span>{t('Runtime defaults')}</span>
        </div>

        <Field label={t('Runtime')}>
          <AppSelect
            value={provider}
            onValueChange={setProvider}
            options={providerOptions}
            disabled={!loaded || saving}
            triggerClassName="w-full"
          />
        </Field>

        <Field label={t('Model')}>
          <input
            type="text"
            maxLength={500}
            value={model}
            disabled={!isAdmin || !loaded || saving}
            onChange={(e) => setModel(e.target.value)}
            placeholder={t('Leave blank for runtime default')}
            className={inputClasses}
          />
        </Field>

        <Field label={t('Thinking effort')}>
          <input
            type="text"
            list="runtime-default-effort-options"
            maxLength={100}
            value={effort}
            disabled={!isAdmin || !loaded || saving}
            onChange={(e) => setEffort(e.target.value)}
            placeholder={t('Leave blank for runtime default')}
            className={inputClasses}
          />
          <datalist id="runtime-default-effort-options">
            {EFFORT_SUGGESTIONS.map((value) => (
              <option key={value} value={value} />
            ))}
          </datalist>
        </Field>

        {isAdmin && (
          <div className="flex justify-end gap-2 pt-1">
            {(current.model || current.effort) && (
              <Button
                size="sm"
                variant="secondary"
                type="button"
                disabled={saving}
                onClick={() => {
                  setDraft({ provider, model: '', effort: '' })
                }}
              >
                {t('Clear')}
              </Button>
            )}
            <Button size="sm" type="submit" disabled={!loaded || !dirty || saving}>
              {saving ? t('Saving…') : t('Save changes')}
            </Button>
          </div>
        )}
      </form>
      {!isAdmin && <AdminOnlyHint teamId={team.id} />}
    </div>
  )
}
