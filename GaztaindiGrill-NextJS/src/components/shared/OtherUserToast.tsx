"use client"
import { Users, X } from 'lucide-react'

export type OtherUserToastTone = 'green' | 'red' | 'blue' | 'danger'

// A stronger tint and a side bar than sonner's rich colors, so others' actions read apart from your own.
const TONES: Record<OtherUserToastTone, { card: string, name: string, close: string }> = {
  green: { card: 'bg-green-100 border-green-300 border-l-green-600 text-green-900', name: 'text-green-700', close: 'text-green-600 hover:text-green-900' },
  red: { card: 'bg-red-100 border-red-300 border-l-red-600 text-red-900', name: 'text-red-700', close: 'text-red-600 hover:text-red-900' },
  blue: { card: 'bg-blue-100 border-blue-300 border-l-blue-600 text-blue-900', name: 'text-blue-700', close: 'text-blue-600 hover:text-blue-900' },
  danger: { card: 'bg-red-600 border-red-700 border-l-red-900 text-white', name: 'text-red-100', close: 'text-red-100 hover:text-white' },
}

export function OtherUserToast({ user, message, tone, onClose }: {
  user: string
  message: string
  tone: OtherUserToastTone
  onClose?: () => void
}) {
  const colors = TONES[tone]
  return (
    <div className={`flex w-[356px] max-w-full items-start gap-2 rounded-lg border border-l-4 p-4 shadow-lg ${colors.card}`}>
      <div className="min-w-0 flex-1">
        <div className={`flex items-center gap-1.5 text-xs font-semibold ${colors.name}`}>
          <Users className="h-3.5 w-3.5 flex-shrink-0" />
          <span className="truncate">{user}</span>
        </div>
        <div className="mt-1 text-sm font-medium leading-snug">{message}</div>
      </div>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Itxi" className={colors.close}>
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  )
}
