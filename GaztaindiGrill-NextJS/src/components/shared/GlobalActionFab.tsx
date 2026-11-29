"use client"

import React, { useState, useRef, useEffect } from 'react'
import { MoreVertical, RotateCcw, X, AlertOctagon, UserRound } from 'lucide-react'
import { useSystemActions } from '@/hooks/useSystemActions'
import { useCurrentUser } from '@/contexts/CurrentUserContext'
import { cn } from '@/utils'

export function GlobalActionFab() {
  const [isOpen, setIsOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const { handleSystemReset, handleEmergencyStop, isConnected } = useSystemActions()
  const { openUserModal } = useCurrentUser()

  // --- CONFIGURACIÓN DE ACCIONES ---
  const actions = [
    {
      label: 'Resetear sistema',
      icon: RotateCcw,
      danger: false,
      disabled: !isConnected,
      onClick: async () => {
        const confirmed = window.confirm("¿Estás seguro de que quieres resetear todo el sistema? Los actuadores se moverán al tope superior.")
        if (confirmed) {
          await handleSystemReset()
        }
      }
    },
    {
      label: 'Parada de emergencia',
      icon: AlertOctagon,
      danger: true,
      disabled: !isConnected,
      onClick: async () => {
        const confirmed = window.confirm("¿PARADA DE EMERGENCIA? Se detendrán todos los movimientos inmediatamente.")
        if (confirmed) {
          await handleEmergencyStop()
        }
      }
    },
    {
      // Not MQTT-backed, so it stays available while the grill is offline.
      label: 'Cambiar usuario',
      icon: UserRound,
      danger: false,
      disabled: false,
      onClick: async () => {
        openUserModal()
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
        <div className="mb-[12px] bg-white rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.2)] border border-gray-100 p-[6px] min-w-[180px] animate-in fade-in slide-in-from-bottom-2 duration-200">
          <div className="flex flex-col gap-[2px]">
            {actions.map((item) => (
              <button
                key={item.label}
                disabled={item.disabled}
                onClick={async () => {
                  await item.onClick()
                  setIsOpen(false)
                }}
                className={cn(
                  "w-full flex items-center gap-[10px] px-[14px] py-[10px] rounded-lg text-xs font-medium transition-colors",
                  item.disabled 
                    ? "text-gray-300 cursor-not-allowed" 
                    : item.danger 
                      ? "text-red-600 hover:bg-red-50 active:bg-red-100" 
                      : "text-gray-600 hover:bg-gray-50 active:bg-gray-100"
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
          "w-[44px] h-[44px] rounded-full flex items-center justify-center shadow-[0_8px_30px_rgb(0,0,0,0.15)] transition-all duration-300 active:scale-95 border border-gray-50",
          isOpen 
            ? "bg-gray-800 text-white rotate-90" 
            : "bg-white text-gray-500 hover:bg-gray-50"
        )}
      >
        {isOpen ? <X className="w-[20px] h-[20px]" /> : <MoreVertical className="w-[20px] h-[20px]" />}
      </button>
    </div>
  )
}
