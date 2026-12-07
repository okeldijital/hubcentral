"use client";

import { GoogleAdSlot } from "@/components/GoogleAdSlot";

const SidebarAd = () => {
  return (
    <GoogleAdSlot
      slot="2438666541"
      format="auto"
      label="Advertisement"
      className="my-8 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-5 text-center"
    />
  );
};

export default SidebarAd;
