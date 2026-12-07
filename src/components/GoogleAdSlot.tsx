"use client";

import { useEffect } from "react";
import { ADSENSE_CLIENT, loadAdSense } from "@/lib/consent";
import { useConsent } from "@/components/consent/ConsentProvider";

const pushedSlots = new Set<string>();

interface GoogleAdSlotProps {
  slot: string;
  format?: string;
  layout?: string;
  className?: string;
  label?: string;
}

/**
 * Renders an AdSense slot only after advertising consent. Until then the
 * position stays empty: no adsbygoogle.js request and no ad push.
 */
export function GoogleAdSlot({ slot, format, layout, className, label }: GoogleAdSlotProps) {
  const { ready, advertising } = useConsent();
  const show = ready && advertising;

  useEffect(() => {
    if (!show || pushedSlots.has(slot)) return;
    pushedSlots.add(slot);
    loadAdSense();
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch (error) {
      console.error("AdSense error:", error instanceof Error ? error.message : error);
    }
  }, [show, slot]);

  if (!show) return null;

  return (
    <aside className={className} data-ad-state="granted">
      {label ? (
        <span className="mb-2 block text-xs font-medium uppercase tracking-widest text-[var(--text-muted)]">
          {label}
        </span>
      ) : null}
      <ins
        className="adsbygoogle"
        style={{ display: "block" }}
        data-ad-client={ADSENSE_CLIENT}
        data-ad-slot={slot}
        {...(format ? { "data-ad-format": format } : {})}
        {...(layout ? { "data-ad-layout": layout } : {})}
        {...(format === "auto" ? { "data-full-width-responsive": "true" } : {})}
      />
    </aside>
  );
}
