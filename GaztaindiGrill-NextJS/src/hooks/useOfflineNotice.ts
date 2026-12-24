import { useCallback } from 'react'
import { toast } from 'sonner'
import { useMqtt } from './useMqtt'
import { ConnectionStatus } from '@/types'

const NOTICE_MS = 2000

// Says why nothing happens when a control is pressed with no grill to answer it.
export function useOfflineNotice() {
  const { espConnectionStatus, clientConnectionStatus } = useMqtt()

  return useCallback(() => {
    let message = 'Parrilla itzalita dago'
    if (clientConnectionStatus !== ConnectionStatus.Online) message = 'Ez dago konexiorik'
    else if (espConnectionStatus === ConnectionStatus.Connecting) message = 'Parrillarekin konektatzen...'

    // One id, so pressing again does not pile them up.
    toast.warning(message, { id: 'offline-notice', duration: NOTICE_MS })
  }, [espConnectionStatus, clientConnectionStatus])
}
