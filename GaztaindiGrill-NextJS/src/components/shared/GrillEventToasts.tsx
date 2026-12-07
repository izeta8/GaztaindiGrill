"use client"
import { useEffect } from 'react'
import { toast } from 'sonner'
import { useMqtt } from '@/hooks/useMqtt'
import { useCurrentUser } from '@/contexts/CurrentUserContext'
import { TOPICS, GRILL_EVENTS, PAYLOAD_DUAL } from '@/constants/mqtt'
import { ConnectionStatus } from '@/types'
import { OtherUserToast, type OtherUserToastTone } from '@/components/shared/OtherUserToast'

type GrillEvent = {
  type: string
  user?: string
  grill?: number
  program?: string
  step?: number
  mode?: string
}

const TOAST_DURATION_MS = 6000

function describe(event: GrillEvent): { message: string, tone: OtherUserToastTone } | null {
  switch (event.type) {
    case GRILL_EVENTS.PROGRAM_STARTED:
      return { message: `"${event.program}" programa abiarazi da ${event.grill === 1 ? 'eskuineko' : 'ezkerreko'} parrilan`, tone: 'green' }
    case GRILL_EVENTS.PROGRAM_CANCELLED:
      return { message: `"${event.program}" programa kantzelatu da`, tone: 'red' }
    case GRILL_EVENTS.STEP_SKIPPED:
      return { message: `Programaren ${(event.step ?? 0) + 1}. pausua saltatu da`, tone: 'blue' }
    case GRILL_EVENTS.STEP_EDITED:
      return { message: `Programaren ${(event.step ?? 0) + 1}. pausua editatu da`, tone: 'blue' }
    case GRILL_EVENTS.MODE_CHANGED:
      return { message: `Parrillaren erabilera modua aldatu da: ${event.mode === PAYLOAD_DUAL ? 'Batera' : 'Banaka'}`, tone: 'blue' }
    case GRILL_EVENTS.EMERGENCY_STOP:
      return { message: 'Larrialdiko galdialdia aktibatu da', tone: 'danger' }
    default:
      // program_completed is for Home Assistant: the page already shows the program ending.
      return null
  }
}

// Toasts what other people do on the grill. Your own actions already answer through status/result.
export function GrillEventToasts() {
  const { subscribe, clientConnectionStatus } = useMqtt()
  const { currentUser } = useCurrentUser()
  const myName = currentUser?.name.toLowerCase()

  useEffect(() => {
    if (clientConnectionStatus !== ConnectionStatus.Online) return

    let unsubscribe: (() => void) | null = null
    let isMounted = true

    const handleEvent = (_topic: string, payload: Uint8Array) => {
      let event: GrillEvent
      try {
        event = JSON.parse(payload.toString())
      } catch (err) {
        console.error('[MQTT] Could not parse a grill event:', err)
        return
      }
      if (event.user && event.user.toLowerCase() === myName) return

      const shown = describe(event)
      if (!shown) return
      const isEmergency = event.type === GRILL_EVENTS.EMERGENCY_STOP
      toast.custom((id) => (
        <OtherUserToast user={event.user || 'Norbait'} message={shown.message} tone={shown.tone} onClose={() => toast.dismiss(id)} />
      ), { duration: isEmergency ? Infinity : TOAST_DURATION_MS })
    }

    subscribe(`grill/${TOPICS.GLOBAL.EVENT}`, handleEvent)
      .then((fn) => {
        if (isMounted) unsubscribe = fn
        else fn()
      })
      .catch((err) => console.error('[MQTT] Could not subscribe to grill events:', err))

    return () => {
      isMounted = false
      if (unsubscribe) unsubscribe()
    }
  }, [clientConnectionStatus, subscribe, myName])

  return null
}
