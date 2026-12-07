"use client";

import { useEffect, useRef, useState } from "react";
import {
  ADVERTISING_NOTICE,
  BANNER_BODY,
  COOKIE_POLICY_URL,
  FAILSAFE_ADSENSE_LINE,
  FAILSAFE_BANNER_BODY,
  PRIVACY_POLICY_URL,
  type ConsentChoice,
} from "@/lib/consent";

const choiceButtonClass =
  "inline-flex min-h-11 w-full items-center justify-center rounded-lg border-2 border-[var(--text-primary)] bg-[var(--background)] px-3 py-2 text-center text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-2)]";

const policyLinkClass = "font-semibold text-[var(--brand-text)] underline";

function PolicyLinks() {
  return (
    <>
      <a className={policyLinkClass} href={COOKIE_POLICY_URL}>
        Cookie notice
      </a>{" "}
      <a className={policyLinkClass} href={PRIVACY_POLICY_URL}>
        Privacy notice
      </a>
    </>
  );
}

export interface ConsentBannerProps {
  mode: "bar" | "manage" | null;
  choice: ConsentChoice;
  /**
   * False only on the unprompted fail-safe (`gdprApplies` true, v1.1 banner).
   * The advertising button and checkbox are omitted from the tree, so they
   * are not announced and not in the tab order. Every other v1.1 path keeps
   * both controls.
   */
  allowAdvertising: boolean;
  onAcceptAnalytics: () => void;
  onAcceptAdvertising: () => void;
  onRejectAll: () => void;
  onOpenManage: () => void;
  onSave: (choice: ConsentChoice) => void;
}

function ManageChoices({
  choice,
  allowAdvertising,
  onSave,
  onRejectAll,
}: {
  choice: ConsentChoice;
  allowAdvertising: boolean;
  onSave: (choice: ConsentChoice) => void;
  onRejectAll: () => void;
}) {
  const [analytics, setAnalytics] = useState(choice.analytics);
  const [advertising, setAdvertising] = useState(choice.advertising);

  return (
    <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--background)] p-4">
      <div className={allowAdvertising ? "grid gap-3 sm:grid-cols-2" : "grid gap-3"}>
        <label className="flex items-start gap-3 text-sm font-semibold text-[var(--text-primary)]">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4"
            checked={analytics}
            onChange={(event) => setAnalytics(event.target.checked)}
          />
          Analytics
        </label>
        {allowAdvertising ? (
          <label className="flex items-start gap-3 text-sm font-semibold text-[var(--text-primary)]">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4"
              checked={advertising}
              onChange={(event) => setAdvertising(event.target.checked)}
            />
            Advertising (personalised Google ads)
          </label>
        ) : null}
      </div>
      <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]" data-testid="consent-advertising-notice">
        {allowAdvertising ? ADVERTISING_NOTICE : FAILSAFE_ADSENSE_LINE} <PolicyLinks />
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          className={choiceButtonClass}
          onClick={() => onSave({ analytics, advertising: allowAdvertising ? advertising : false })}
        >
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
  allowAdvertising,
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

  const body = allowAdvertising ? BANNER_BODY : FAILSAFE_BANNER_BODY;

  return (
    <div
      role="region"
      aria-label="Cookie consent"
      ref={panelRef}
      data-testid="consent-banner"
      className="fixed inset-x-0 bottom-0 z-40 max-h-[70vh] overflow-y-auto border-t border-[var(--border)] bg-[var(--surface-1)] shadow-[0_-8px_24px_rgba(0,0,0,0.08)]"
    >
      <div className="mx-auto max-w-6xl px-4 py-4 md:px-6">
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]" data-testid="consent-banner-body">
          {body.includes("“Cookie settings”") ? (
            <>
              {body.slice(0, body.indexOf("“Cookie settings”"))}
              <button
                type="button"
                className="font-semibold text-[var(--brand-text)] underline"
                onClick={onOpenManage}
              >
                “Cookie settings”
              </button>
              {body.slice(body.indexOf("“Cookie settings”") + "“Cookie settings”".length)}
            </>
          ) : (
            body
          )}{" "}
          <PolicyLinks />
        </p>

        {mode === "manage" && (
          <ManageChoices
            key={`${choice.analytics}-${choice.advertising}-${allowAdvertising}`}
            choice={choice}
            allowAdvertising={allowAdvertising}
            onRejectAll={onRejectAll}
            onSave={onSave}
          />
        )}

        {mode === "bar" && (
          <div
            className={
              allowAdvertising
                ? "mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4"
                : "mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3"
            }
          >
            <button type="button" className={choiceButtonClass} onClick={onAcceptAnalytics}>
              Accept analytics
            </button>
            {allowAdvertising ? (
              <button type="button" className={choiceButtonClass} onClick={onAcceptAdvertising}>
                Accept advertising
              </button>
            ) : null}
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
