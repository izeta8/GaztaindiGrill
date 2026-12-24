"use client";

import React, { useEffect, useRef, useState } from "react";

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  // Off for a modal there is no useful way to dismiss, such as picking a user on first entry.
  dismissible?: boolean;
}

type ViewportInsets = { top: number; bottom: number };

const ZERO_INSETS: ViewportInsets = { top: 0, bottom: 0 };

function readViewportInsets(): ViewportInsets {
  if (typeof window === "undefined") return ZERO_INSETS;

  // Inside a same-origin iframe (Home Assistant Ingress), the iframe's own visualViewport
  // keeps the layout height when the phone keyboard opens; only window.top's shrinks.
  try {
    const topWin = window.top;
    const frame = window.frameElement;
    const topVv = topWin?.visualViewport;
    if (topWin && topWin !== window && frame && topVv) {
      const rect = frame.getBoundingClientRect();
      const visibleTop = Math.max(0, topVv.offsetTop - rect.top);
      const visibleBottom = Math.min(window.innerHeight, topVv.offsetTop + topVv.height - rect.top);
      return {
        top: Math.round(visibleTop),
        bottom: Math.round(Math.max(0, window.innerHeight - visibleBottom)),
      };
    }
  } catch {
    // Cross-origin parent: fall back to this window's visualViewport.
  }

  const vv = window.visualViewport;
  if (!vv) return ZERO_INSETS;

  const top = Math.max(0, vv.offsetTop);
  const bottom = Math.max(0, window.innerHeight - (vv.offsetTop + vv.height));
  return { top: Math.round(top), bottom: Math.round(bottom) };
}

export const Modal: React.FC<ModalProps> = ({ isOpen, onClose, children, dismissible = true }) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [insets, setInsets] = useState<ViewportInsets>(ZERO_INSETS);

  // Close on ESC with proper cleanup (hook must run unconditionally)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dismissible) onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose, dismissible]);

  // Track the visible viewport above the virtual keyboard so the modal shrinks and stays scrollable.
  useEffect(() => {
    if (!isOpen) {
      setInsets(ZERO_INSETS);
      return;
    }

    const update = () => {
      const next = readViewportInsets();
      setInsets((prev) => (prev.top === next.top && prev.bottom === next.bottom ? prev : next));

      // Keep the focused input inside the modal visible once the keyboard shrinks it.
      const active = document.activeElement;
      if (next.bottom > 0 && active instanceof HTMLElement && dialogRef.current?.contains(active)) {
        requestAnimationFrame(() => active.scrollIntoView({ block: "nearest" }));
      }
    };

    update();

    const cleanups: (() => void)[] = [];
    const listen = (target: EventTarget | null | undefined, event: string) => {
      if (!target) return;
      target.addEventListener(event, update);
      cleanups.push(() => target.removeEventListener(event, update));
    };

    listen(window, "resize");
    listen(window.visualViewport, "resize");
    listen(window.visualViewport, "scroll");

    try {
      const topWin = window.top;
      if (topWin && topWin !== window) {
        listen(topWin, "resize");
        listen(topWin.visualViewport, "resize");
        listen(topWin.visualViewport, "scroll");
      }
    } catch {
      // Cross-origin parent cannot be observed.
    }

    return () => cleanups.forEach((cleanup) => cleanup());
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70 px-4"
      style={{
        paddingTop: `calc(1rem + ${insets.top}px)`,
        paddingBottom: `calc(1rem + ${insets.bottom}px)`,
      }}
      aria-modal="true"
      role="dialog"
      aria-labelledby="step-modal-title"
      onClick={dismissible ? onClose : undefined}
    >
      <div
        ref={dialogRef}
        className="bg-card rounded-2xl shadow-xl dark:border dark:border-gray-200 w-full max-w-md max-h-[min(100%,90dvh)] overflow-y-auto overscroll-contain"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
};
