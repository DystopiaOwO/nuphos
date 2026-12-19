import { useEffect, useState } from 'react'

import { api } from '../../api'

import type { SessionConfigOption } from '../../api/session-config-types'
import type { AppSelectOption } from '../../components/ui/select'
import type { RuntimeInstance } from '../../types/runtime'

const EFFORT_SUGGESTIONS: SessionConfigOption['options'] = [
  { value: 'low', name: 'low' },
  { value: 'medium', name: 'medium' },
  { value: 'high', name: 'high' },
  { value: 'xhigh', name: 'xhigh' },
]

export function pickRuntimeForProvider(
  instances: readonly RuntimeInstance[],
  provider: string,
): RuntimeInstance | undefined {
  if (provider === '*') return undefined
  const matching = instances.filter((r) => r.provider === provider && r.status === 'active')

  return (
    matching.find((r) => !r.notReady && (r.kind !== 'local' || r.local?.online !== false)) ??
    matching[0]
  )
}

export function buildSelectOptions(
  items: SessionConfigOption['options'],
  currentValue: string,
  defaultLabel: string,
): AppSelectOption[] {
  const options: AppSelectOption[] = [
    { value: '', label: defaultLabel },
    ...items.map((item) => ({
      value: item.value,
      label: item.name,
      ...(item.description ? { description: item.description } : {}),
    })),
  ]

  if (currentValue && !items.some((item) => item.value === currentValue)) {
    options.push({ value: currentValue, label: currentValue })
  }

  return options
}

export function useProviderModelConfig(
  teamId: string,
  runtimeId: string | undefined,
  model: string,
) {
  const [result, setResult] = useState<{
    runtimeId: string
    options: SessionConfigOption[]
  } | null>(null)

  useEffect(() => {
    if (!runtimeId) return
    let active = true

    api
      .atlasGetRuntimeModelConfig(teamId, runtimeId, model ? { model } : {})
      .then((res) => {
        if (active) setResult({ runtimeId, options: res.options })
      })
      .catch(() => {
        if (active) setResult({ runtimeId, options: [] })
      })

    return () => {
      active = false
    }
  }, [teamId, runtimeId, model])

  const options = runtimeId && result?.runtimeId === runtimeId ? result.options : []
  const effortOptions = options.find((o) => o.kind === 'effort')?.options ?? []

  return {
    modelOptions: options.find((o) => o.kind === 'model')?.options ?? [],
    effortOptions: effortOptions.length > 0 ? effortOptions : EFFORT_SUGGESTIONS,
  }
}
