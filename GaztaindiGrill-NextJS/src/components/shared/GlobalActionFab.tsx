"use client"

import React, { useState, useRef, useEffect } from 'react'
import { MoreVertical, RotateCcw, X, AlertOctagon, UserRound, Moon, Sun, SunMoon } from 'lucide-react'
import { useSystemActions } from '@/hooks/useSystemActions'
import { useOfflineNotice } from '@/hooks/useOfflineNotice'
import { useCurrentUser } from '@/contexts/CurrentUserContext'
import { useTheme, type ThemeMode } from '@/contexts/ThemeContext'
import { cn } from '@/utils'

const THEME_OPTIONS: { mode: ThemeMode; label: string; icon: typeof Sun }[] = [
  { mode: 'auto', label: 'Auto', icon: SunMoon },
  { mode: 'light', label: 'Argia', icon: Sun },
  { mode: 'dark', label: 'Iluna', icon: Moon },
]

export function GlobalActionFab() {
  const [isOpen, setIsOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const { handleSystemReset, handleEmergencyStop, isConnected } = useSystemActions()
  const warnOffline = useOfflineNotice()
  const { openUserModal } = useCurrentUser()
  const { themeMode, setThemeMode } = useTheme()

  // --- CONFIGURACIÓN DE ACCIONES ---
  const actions = [
    {
      label: 'Sistema berrezarri',
      icon: RotateCcw,
      danger: false,
      disabled: !isConnected,
      onClick: async () => {
        const confirmed = window.confirm("Ziur zaude sistema osoa berrezarri nahi duzula? Aktuadoreak goiko mugara igoko dira.")
        if (confirmed) {
          await handleSystemReset()
        }
      }
    },
    {
      // Not MQTT-backed, so it stays available while the grill is offline.
      label: 'Erabiltzailea aldatu',
      icon: UserRound,
      danger: false,
      disabled: false,
      onClick: async () => {
        openUserModal()
      }
    },
    {
      label: 'Larrialdiko geldialdia',
      icon: AlertOctagon,
      danger: true,
      disabled: !isConnected,
      onClick: async () => {
        const confirmed = window.confirm("LARRIALDIKO GELDIALDIA? Mugimendu guztiak berehala geldituko dira.")
        if (confirmed) {
          await handleEmergencyStop()
        }
      }
    },
  ]

  // Cerrar menú al hacer click fuera del componente
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  return (
    <div className="fixed bottom-[24px] right-[24px] z-50 flex flex-col items-end" ref={menuRef}>
      
      {/* MENÚ DESPLEGABLE */}
      {isOpen && (
        <div className="mb-[12px] bg-card rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.2)] border border-gray-100 p-[6px] min-w-[180px] animate-in fade-in slide-in-from-bottom-2 duration-200">
          {/* Leaves the menu open, so the change is seen and can be undone at once. */}
          <div role="group" aria-label="Itxura" className="mb-[6px] flex gap-[2px] rounded-lg bg-gray-100 p-[3px]">
            {THEME_OPTIONS.map((option) => (
              <button
                key={option.mode}
                type="button"
                aria-pressed={themeMode === option.mode}
                onClick={() => setThemeMode(option.mode)}
                className={cn(
                  "flex flex-1 flex-col items-center gap-[3px] rounded-md px-[8px] py-[7px] text-xs font-medium transition-colors",
                  themeMode === option.mode
                    ? "bg-card text-gray-900 shadow-sm dark:bg-gray-300"
                    : "text-gray-500 hover:text-gray-700"
                )}
              >
                <option.icon className="w-[16px] h-[16px]" />
                {option.label}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-[2px]">
            {actions.map((item) => (
              <button
                key={item.label}
                aria-disabled={item.disabled}
                onClick={async () => {
                  if (item.disabled) {
                    warnOffline()
                    return
                  }
                  await item.onClick()
                  setIsOpen(false)
                }}
                className={cn(
                  "w-full flex items-center gap-[10px] px-[14px] py-[10px] rounded-lg text-xs font-medium transition-colors",
                  item.disabled 
                    ? "text-gray-300 cursor-not-allowed" 
                    : item.danger 
                      ? "text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 active:bg-red-100 dark:active:bg-red-500/25" 
                      : "text-gray-600 hover:bg-gray-50 dark:hover:bg-gray-100 active:bg-gray-100 dark:active:bg-gray-200"
                )}
              >
                <item.icon className="w-[14px] h-[14px]" />
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* BOTÓN FLOTANTE (FAB) */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          "w-[44px] h-[44px] rounded-full flex items-center justify-center shadow-[0_8px_30px_rgb(0,0,0,0.15)] transition-all duration-300 active:scale-95 border border-gray-50 dark:border-gray-200",
          isOpen 
            ? "bg-gray-800 text-white dark:text-gray-50 rotate-90" 
            : "bg-card text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-100"
        )}
      >
        {isOpen ? <X className="w-[20px] h-[20px]" /> : <MoreVertical className="w-[20px] h-[20px]" />}
      </button>
    </div>
  )
}
