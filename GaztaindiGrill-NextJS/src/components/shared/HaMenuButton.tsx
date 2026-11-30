"use client";

import { useEffect, useState } from "react";
import { Menu } from "lucide-react";

// Inside Home Assistant (served through its ingress proxy, so same origin) the page is an
// iframe of HA's own window. The element below opens and closes HA's sidebar on the
// "hass-toggle-menu" event, like HA's own menu button does. It is HA internals, not an API:
// if an update renames it, the button stays hidden instead of breaking anything.
function haMainElement(): Element | null {
  try {
    if (window.parent === window) return null;
    const root = window.parent.document.querySelector("home-assistant")?.shadowRoot;
    return root?.querySelector("home-assistant-main") ?? null;
  } catch {
    // A parent from another origin cannot be read.
    return null;
  }
}

// Only on narrow screens, where HA hides its sidebar and the panel has no header.
export function HaMenuButton() {
  const [insideHa, setInsideHa] = useState(false);

  useEffect(() => {
    setInsideHa(haMainElement() !== null);
  }, []);

  if (!insideHa) return null;

  const toggleMenu = () => {
    haMainElement()?.dispatchEvent(
      new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }),
    );
  };

  return (
    <button
      type="button"
      onClick={toggleMenu}
      aria-label="Ireki menua"
      className="shrink-0 mr-[4px] p-[8px] rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground min-[870px]:hidden"
    >
      <Menu className="h-[20px] w-[20px]" />
    </button>
  );
}
