"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  applyConsentChoice,
  choiceFromTcf,
  commitConsentPath,
  detectTcfRegion,
  openGooglePrivacySettings,
  readConsent,
  subscribeTcfConsent,
  writeConsent,
  type ConsentChoice,
} from "@/lib/consent";
import { ConsentBanner } from "./ConsentBanner";

export type ConsentPath = "pending" | "tcf" | "custom";

interface ConsentContextValue {
  ready: boolean;
  path: ConsentPath;
  analytics: boolean;
  advertising: boolean;
  openPrivacySettings: () => void;
}

const ConsentContext = createContext<ConsentContextValue | null>(null);

const denied: ConsentChoice = { analytics: false, advertising: false };

export function useConsent(): ConsentContextValue {
  const value = useContext(ConsentContext);
  if (!value) {
    throw new Error("useConsent must be used within ConsentProvider");
  }
  return value;
}

export function ConsentProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [path, setPath] = useState<ConsentPath>("pending");
  const [choice, setChoice] = useState<ConsentChoice>(denied);
  const [banner, setBanner] = useState<"bar" | "manage" | null>(null);
  const [allowAdvertising, setAllowAdvertising] = useState(true);
  const pathRef = useRef<ConsentPath>("pending");
  const queuedOpen = useRef(false);
  const gdprAppliesRef = useRef(false);

  const applyCustom = useCallback((next: ConsentChoice) => {
    const safe: ConsentChoice = gdprAppliesRef.current
      ? { analytics: next.analytics, advertising: false }
      : next;
    writeConsent(safe);
    applyConsentChoice(safe, { gdprApplies: gdprAppliesRef.current });
    setChoice(safe);
    setBanner(null);
  }, []);

  const openPrivacySettings = useCallback(() => {
    if (pathRef.current === "pending") {
      queuedOpen.current = true;
      return;
    }
    if (pathRef.current === "tcf") {
      openGooglePrivacySettings();
      return;
    }
    setBanner("manage");
  }, []);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe = () => {};

    detectTcfRegion().then((signal) => {
      if (cancelled) return;
      if (signal.status === "applies") {
        pathRef.current = "tcf";
        setPath("tcf");
        commitConsentPath("tcf");
        setBanner(null);
        if (signal.reason === "choice" && signal.tcData) {
          const next = choiceFromTcf(signal.tcData);
          applyConsentChoice(next);
          setChoice(next);
        }
        setReady(true);
        unsubscribe = subscribeTcfConsent((tcData) => {
          const next = choiceFromTcf(tcData);
          applyConsentChoice(next);
          setChoice(next);
        });
        if (queuedOpen.current) {
          queuedOpen.current = false;
          openGooglePrivacySettings();
        }
        return;
      }

      // does-not-apply, timeout, missing, and unprompted (gdprApplies true
      // with no tcString and no Google message inside the timeout).
      const gdprApplies = signal.status === "unprompted";
      gdprAppliesRef.current = gdprApplies;
      setAllowAdvertising(!gdprApplies);
      pathRef.current = "custom";
      setPath("custom");
      commitConsentPath("custom");
      const stored = readConsent();
      if (stored) {
        const safe = gdprApplies ? { analytics: stored.analytics, advertising: false } : stored;
        applyConsentChoice(safe, { gdprApplies });
        setChoice(safe);
        setBanner(queuedOpen.current ? "manage" : null);
      } else {
        setChoice(denied);
        setBanner(queuedOpen.current ? "manage" : "bar");
      }
      queuedOpen.current = false;
      setReady(true);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const value = useMemo<ConsentContextValue>(
    () => ({
      ready,
      path,
      analytics: choice.analytics,
      advertising: choice.advertising,
      openPrivacySettings,
    }),
    [ready, path, choice.analytics, choice.advertising, openPrivacySettings]
  );

  return (
    <ConsentContext.Provider value={value}>
      {children}
      {path === "custom" && (
        <ConsentBanner
          mode={banner}
          choice={choice}
          allowAdvertising={allowAdvertising}
          onAcceptAnalytics={() => applyCustom({ analytics: true, advertising: false })}
          onAcceptAdvertising={() => applyCustom({ analytics: false, advertising: true })}
          onRejectAll={() => applyCustom(denied)}
          onOpenManage={() => setBanner("manage")}
          onSave={applyCustom}
        />
      )}
    </ConsentContext.Provider>
  );
}
