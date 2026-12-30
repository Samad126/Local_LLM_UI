import type { ThinkLevel, ThinkMode } from '@/types'
import type { ReactNode } from 'react'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { Slider } from '@/components/ui/slider'

const NONE = '__none__'

// shadcn Select with a flat options list. value '' shows the placeholder (Radix forbids empty item values).
export function Pick({
  value,
  onChange,
  options,
  placeholder,
  disabled,
}: {
  value: string
  onChange: (v: string) => void
  options: { value: string; label: ReactNode; group?: string }[]
  placeholder?: string
  disabled?: boolean
}) {
  const groups = [...new Set(options.map((o) => o.group ?? ''))]
  const item = (o: (typeof options)[number]) => (
    <SelectItem key={o.value || NONE} value={o.value || NONE}>
      {o.label}
    </SelectItem>
  )
  return (
    <Select
      value={value === '' ? undefined : value}
      onValueChange={(v) => v !== NONE && onChange(v)}
      disabled={disabled}
    >
      <SelectTrigger className="w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {groups.map((g) =>
          g ? (
            <SelectGroup key={g}>
              <SelectLabel>{g}</SelectLabel>
              {options.filter((o) => o.group === g).map(item)}
            </SelectGroup>
          ) : (
            options.filter((o) => !o.group).map(item)
          ),
        )}
      </SelectContent>
    </Select>
  )
}

export function Check({
  checked,
  onChange,
  children,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  children: ReactNode
}) {
  return (
    <label className="check">
      <Checkbox checked={checked} onCheckedChange={(v) => onChange(v === true)} /> {children}
    </label>
  )
}

export function Range({
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  value: number
  min: number
  max: number
  step?: number
  onChange: (v: number) => void
}) {
  return (
    <Slider className="my-2" value={[value]} min={min} max={max} step={step} onValueChange={(v) => onChange(v[0])} />
  )
}

export const THINK_OPTIONS: { value: ThinkMode; label: string }[] = [
  { value: 'default', label: 'Model default' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off (faster)' },
]
/** gpt-oss has no "off": the default is its minimum level. */
export const LEVEL_THINK_OPTIONS: { value: ThinkMode; label: string }[] = [
  { value: 'default', label: 'Minimum (low)' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
]
const LEVEL_LABELS: Record<ThinkLevel, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra high (slowest)',
}
/** For models with both an off switch and levels (Qwen4). */
export const levelOptions = (levels: ThinkLevel[]): { value: ThinkMode; label: string }[] => [
  { value: 'default', label: 'Model default' },
  { value: 'off', label: 'Off (faster)' },
  ...levels.map((l) => ({ value: l, label: LEVEL_LABELS[l] })),
]
export const SEARCH_ENGINE_OPTIONS = [
  { value: 'ddg', label: 'DuckDuckGo (no key)' },
  { value: 'searxng', label: 'SearXNG (self-hosted)' },
]
