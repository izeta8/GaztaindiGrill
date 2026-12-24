"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { useMqtt } from "@/hooks/useMqtt";
import { useOfflineNotice } from "@/hooks/useOfflineNotice";
import { useCurrentMode } from "@/contexts/CurrentModeContext";
import { ConnectionStatus, GrillModes, ResetStatus } from "@/types";
import { TOPICS } from "@/constants/mqtt";
import GrillScene from "@/components/three/GrillScene";
import { Button } from "@/components/ui/Button";

// How long to wait for the grill to stop the sync before letting the user try again.
const CANCEL_TIMEOUT_MS = 10_000;

export const ResettingOverlay = () => {

  const { resetStatus, sendCommand, espConnectionStatus, clientConnectionStatus } = useMqtt();
  const warnOffline = useOfflineNotice();
  const { currentMode } = useCurrentMode();
  const [cancelling, setCancelling] = useState(false);

  const isConnected = espConnectionStatus === ConnectionStatus.Online && clientConnectionStatus === ConnectionStatus.Online;
  const isResetting = resetStatus === ResetStatus.Resetting;

  useEffect(() => {
    if (!isResetting) setCancelling(false);
  }, [isResetting]);

  useEffect(() => {
    if (!cancelling) return;
    const timer = setTimeout(() => {
      setCancelling(false);
      toast.error('Parrillak ez du berdinketa gelditu. Saiatu berriro.');
    }, CANCEL_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [cancelling]);

  if (!isResetting) return null;

  // The same status covers a reboot, which there is nothing to cancel in.
  const canCancel = currentMode === GrillModes.Dual;

  // Going back to single stops both actuators where they are.
  const handleCancel = async () => {
    setCancelling(true);
    try {
      await sendCommand(`grill/${TOPICS.MODE.REQUEST_MODE_CHANGE}`, GrillModes.Single);
    } catch (error) {
      setCancelling(false);
      toast.error('Ezin izan da berdinketa ezeztatu.');
      console.error('Cancel sync error:', error);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-background/80 backdrop-blur-md">
      <div className="flex flex-col items-center space-y-6 p-8 rounded-2xl border border-border bg-card shadow-2xl">

        {/* Content */}
        <div className="text-center">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            Parrilla berrezartzen
          </h2>

          <GrillScene />

          <p className="text-muted-foreground w-full text-center text-sm">
            Aktuadoreak berrezartzen ari dira. Itxaron mesedez.
          </p>
        </div>

        {canCancel && (
          <Button
            variant="danger"
            className="min-h-[44px] w-full rounded-xl px-4"
            onClick={handleCancel}
            disabled={cancelling}
            onBlocked={isConnected ? undefined : warnOffline}
          >
            {cancelling ? 'Ezeztatzen...' : 'Ezeztatu'}
          </Button>
        )}

      </div>
    </div>
  );
};
