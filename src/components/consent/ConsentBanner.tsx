"use client";

import { useEffect, useRef, useState } from "react";
import { ADVERTISING_NOTICE, BANNER_BODY, type ConsentChoice } from "@/lib/consent";

const choiceButtonClass =
  "inline-flex min-h-11 w-full items-center justify-center rounded-lg border-2 border-[var(--text-primary)] bg-[var(--background)] px-3 py-2 text-center text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-2)]";

export interface ConsentBannerProps {
  mode: "bar" | "manage" | null;
  choice: ConsentChoice;
  onAcceptAnalytics: () => void;
  onAcceptAdvertising: () => void;
  onRejectAll: () => void;
  onOpenManage: () => void;
  onSave: (choice: ConsentChoice) => void;
}

function ManageChoices({
  choice,
  onSave,
  onRejectAll,
}: {
  choice: ConsentChoice;
  onSave: (choice: ConsentChoice) => void;
  onRejectAll: () => void;
}) {
  const [analytics, setAnalytics] = useState(choice.analytics);
  const [advertising, setAdvertising] = useState(choice.advertising);

  return (
    <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--background)] p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex items-start gap-3 text-sm font-semibold text-[var(--text-primary)]">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4"
            checked={analytics}
            onChange={(event) => setAnalytics(event.target.checked)}
          />
          Analytics
        </label>
        <label className="flex items-start gap-3 text-sm font-semibold text-[var(--text-primary)]">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4"
            checked={advertising}
            onChange={(event) => setAdvertising(event.target.checked)}
          />
          Advertising (personalised Google ads)
        </label>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">{ADVERTISING_NOTICE}</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button type="button" className={choiceButtonClass} onClick={() => onSave({ analytics, advertising })}>
          Save choices
        </button>
        <button type="button" className={choiceButtonClass} onClick={onRejectAll}>
          Reject all
        </button>
      </div>
    </div>
  );
}

export function ConsentBanner({
  mode,
  choice,
  onAcceptAnalytics,
  onAcceptAdvertising,
  onRejectAll,
  onOpenManage,
  onSave,
}: ConsentBannerProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mode) {
      delete document.documentElement.dataset.consentBanner;
      document.documentElement.style.removeProperty("--consent-banner-offset");
      return;
    }
    document.documentElement.dataset.consentBanner = mode;
    const panel = panelRef.current;
    if (!panel) return;
    const applyOffset = () => {
      const height = Math.ceil(panel.getBoundingClientRect().height);
      document.documentElement.style.setProperty("--consent-banner-offset", `${height}px`);
    };
    applyOffset();
    const observer = new ResizeObserver(applyOffset);
    observer.observe(panel);
    return () => {
      observer.disconnect();
      delete document.documentElement.dataset.consentBanner;
      document.documentElement.style.removeProperty("--consent-banner-offset");
    };
  }, [mode]);

  if (!mode) return null;

  return (
    <div
      role="region"
      aria-label="Cookie consent"
      ref={panelRef}
      data-testid="consent-banner"
      className="fixed inset-x-0 bottom-0 z-40 max-h-[70vh] overflow-y-auto border-t border-[var(--border)] bg-[var(--surface-1)] shadow-[0_-8px_24px_rgba(0,0,0,0.08)]"
    >
      <div className="mx-auto max-w-6xl px-4 py-4 md:px-6">
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
          {BANNER_BODY.includes("“Cookie settings”") ? (
            <>
              {BANNER_BODY.slice(0, BANNER_BODY.indexOf("“Cookie settings”"))}
              <button
                type="button"
                className="font-semibold text-[var(--brand-text)] underline"
                onClick={onOpenManage}
              >
                “Cookie settings”
              </button>
              {BANNER_BODY.slice(BANNER_BODY.indexOf("“Cookie settings”") + "“Cookie settings”".length)}
            </>
          ) : (
            BANNER_BODY
          )}{" "}
          [Cookie notice] [Privacy notice]
        </p>

        {mode === "manage" && (
          <ManageChoices
            key={`${choice.analytics}-${choice.advertising}`}
            choice={choice}
            onRejectAll={onRejectAll}
            onSave={onSave}
          />
        )}

        {mode === "bar" && (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <button type="button" className={choiceButtonClass} onClick={onAcceptAnalytics}>
              Accept analytics
            </button>
            <button type="button" className={choiceButtonClass} onClick={onAcceptAdvertising}>
              Accept advertising
            </button>
            <button type="button" className={choiceButtonClass} onClick={onRejectAll}>
              Reject all
            </button>
            <button type="button" className={choiceButtonClass} onClick={onOpenManage}>
              Manage
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
