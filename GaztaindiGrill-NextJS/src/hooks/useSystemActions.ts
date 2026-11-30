"use client"

import { useMqtt } from './useMqtt'
import { TOPICS } from '@/constants/mqtt'
import { toast } from 'sonner'

export function useSystemActions() {
  const { sendCommand, clientConnectionStatus, espConnectionStatus } = useMqtt()
  const isConnected = clientConnectionStatus === 'online' && espConnectionStatus === 'online'

  const handleSystemReset = async () => {
    if (!isConnected) {
      toast.error('Ezin da berrezarri: sistema deskonektatuta dago')
      return false
    }

    try {
      // Send restart command to the global topic
      await sendCommand(`grill/${TOPICS.GLOBAL.RESTART}`, "restart")
      toast.success('Berrezartzeko agindua bidalita')
      return true
    } catch (error) {
      console.error('Failed to send reset command:', error)
      toast.error('Errorea berrezartzeko agindua bidaltzean')
      return false
    }
  }

  const handleEmergencyStop = async () => {
    if (!isConnected) {
      toast.error('Ezin da gelditu: sistema deskonektatuta dago')
      return false
    }

    try {
      // Send emergency stop command to the global topic
      await sendCommand(`grill/${TOPICS.GLOBAL.EMERGENCY_STOP}`, "stop")
      toast.success('LARRIALDIKO GELDIALDIA BIDALITA')
      return true
    } catch (error) {
      console.error('Failed to send emergency stop command:', error)
      toast.error('Errorea larrialdiko geldialdia bidaltzean')
      return false
    }
  }

  return {
    handleSystemReset,
    handleEmergencyStop,
    isConnected
  }
}
