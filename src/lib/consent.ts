/**
 * Hybrid consent for HubCentral (legal wording v1.1, task SLK-20261207-01).
 *
 * Region detection uses the IAB TCF `__tcfapi` that Google's Privacy & messaging
 * CMP (Funding Choices) installs. It is not an IP lookup in this app.
 *
 * Timeout: 1500ms (`TCF_DETECT_TIMEOUT_MS`), measured from the start of
 * detection. Google's own tag integration waits 500ms for a CMP, then keeps
 * the default consent state. 1500ms is three times that, long enough for a
 * slow `fundingchoicesmessages.google.com` response to win, and short enough
 * that a visitor is not left without a prompt.
 *
 * Outcomes:
 * - `__tcfapi` never appears: "missing". v1.1 banner, both categories denied.
 * - The API exists but never reports a boolean `gdprApplies`: "timeout".
 *   v1.1 banner, both categories denied.
 * - `gdprApplies` false: "does-not-apply". v1.1 banner.
 * - `gdprApplies` true and, inside the same 1500ms, either a consent string
 *   (`tcString` with `eventStatus` `tcloaded` or `useractioncomplete`) or a
 *   message display (`eventStatus` `cmpuishown`, `ping` `displayStatus`
 *   `visible`, or Google calling `googlefc.controlledMessagingFunction`):
 *   "applies". Google's message is the prompt, or the existing string is the
 *   choice. Our banner stays hidden.
 * - `gdprApplies` true and neither of those signals inside 1500ms:
 *   "unprompted". v1.1 banner, both categories denied. This is the fail-safe
 *   for a CMP that knows the region but never shows a message and never
 *   returns a string (for example before the AdSense message is published).
 *   The banner does not render "Accept advertising" or the advertising
 *   checkbox. AdSense is not loaded on this path. A TCF region must not get
 *   ads without a TCF string.
 *
 * Detection reads the current state when it starts, not only later events.
 * `addEventListener` is called for its immediate callback, plus `getTCData`
 * and `ping`. A Google message that already fired is the bootstrap's
 * `pendingMessage`, or a `{ proceed }` object still in `googlefc.callbackQueue`.
 * Either one is the TCF prompt. That closes the race where the CMP calls
 * `controlledMessagingFunction` before React hydrates.
 *
 * Exactly one prompt. The first decision sticks:
 * - `googlefc.controlledMessagingFunction` is installed before the CMP script.
 *   `message.proceed(true)` runs only when the decision is "applies", so
 *   Google's message is the only prompt.
 * - "unprompted", "timeout", "missing", and "does-not-apply" commit the custom
 *   path and call `message.proceed(false)`.
 * - If Google calls `controlledMessagingFunction` after that commit, the
 *   bootstrap calls `proceed(false)` and does not render Google's message.
 *   The v1.1 banner stays up and remains the only prompt. A late `tcString`
 *   is not subscribed on this path, so it cannot load GA4 or AdSense. The
 *   visitor's banner choice is the only grant.
 *
 * What may load before a grant, and why:
 * - An inline bootstrap (no `src`) sets Consent Mode v2 defaults to denied,
 *   installs the controlled-messaging gate, and creates a sourceless
 *   `googlefcPresent` iframe. None of that makes a network request. The iframe
 *   is the signal Google's manual Privacy & messaging snippet uses so the CMP
 *   binds to this page.
 * - `https://fundingchoicesmessages.google.com/i/pub-4055253888470166?ers=1`
 *   is the CMP message script. It has to load before a choice so `__tcfapi`
 *   can report `gdprApplies` and, in the EEA, UK, or Switzerland, so Google
 *   can render the certified TCF message. The founder configures that message
 *   in the AdSense UI. Checked on 7 Dec 2026, before that message is
 *   published, the URL returns HTTP 200 and a script that does not define
 *   `__tcfapi` and does not request any further Google host. The page then
 *   takes the missing-signal path and shows the v1.1 banner. A 404, or a
 *   script that never reports a boolean `gdprApplies`, does the same.
 * - GA4 (`googletagmanager.com/gtag/js`, `google-analytics.com`) and AdSense
 *   (`pagead2.googlesyndication.com`, `googleads.g.doubleclick.net`, and other
 *   ad hosts) are not inserted and must not be requested before a grant.
 *   This is basic Consent Mode: tags are not loaded "denied" in order to send
 *   cookieless pings.
 *
 * Consent record `hc_consent` is localStorage only (origin-scoped, not sent to
 * the server, not shared with okeldijital.africa). Version 1.1, kept for
 * 183 days (six months), then the banner is shown again.
 */

export const GA_MEASUREMENT_ID = "G-PZWZ2WH48R";
export const ADSENSE_CLIENT = "ca-pub-4055253888470166";
export const ADSENSE_PUBLISHER = "pub-4055253888470166";

export const GA_SCRIPT_URL = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
export const ADSENSE_SCRIPT_URL = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;
export const CMP_SCRIPT_URL = `https://fundingchoicesmessages.google.com/i/${ADSENSE_PUBLISHER}?ers=1`;

export const TCF_DETECT_TIMEOUT_MS = 1500;
export const CONSENT_STORAGE_KEY = "hc_consent";
export const CONSENT_VERSION = "1.1";
/** Six months. The v1.1 wording asks for the choice to be remembered for up to 6 months. */
export const CONSENT_MAX_AGE_MS = 183 * 24 * 60 * 60 * 1000;

/** Google Advertising Products in the IAB Global Vendor List. */
export const GOOGLE_VENDOR_ID = "755";

export const BANNER_BODY =
  "We use cookies on HubCentral. If you accept, we use Google Analytics to understand how the site is used, and Google AdSense to show ads, which may be personalised. Google may process this data outside your country, including outside South Africa, the EEA, the UK and Switzerland. We ask for your consent before using non-essential cookies. You can accept analytics, accept advertising, reject all, or manage your choices. You can change your mind at any time in “Cookie settings”.";

/**
 * Fail-safe only (`gdprApplies` true, advertising controls omitted).
 * Replaces the personalised-AdSense clause. The analytics words stay, as
 * their own sentence. The choice list is the N13 phrase.
 */
export const FAILSAFE_ADSENSE_LINE =
  "HubCentral also uses Google AdSense to show ads, but advertising is switched off while our consent tool is unavailable.";

const FAILSAFE_CHOICE_PHRASE = "You can accept analytics, reject all, or manage your choices.";

export const FAILSAFE_BANNER_BODY =
  "We use cookies on HubCentral. If you accept, we use Google Analytics to understand how the site is used. " +
  FAILSAFE_ADSENSE_LINE +
  " Google may process this data outside your country, including outside South Africa, the EEA, the UK and Switzerland. We ask for your consent before using non-essential cookies. " +
  FAILSAFE_CHOICE_PHRASE +
  " You can change your mind at any time in “Cookie settings”.";

/** Corporate policy pages. Canonical URLs from okel-dijital-web, not clean-URL aliases. */
export const COOKIE_POLICY_URL = "https://okeldijital.africa/cookie-policy.html";
export const PRIVACY_POLICY_URL = "https://okeldijital.africa/privacy-policy.html";

export const ADVERTISING_NOTICE =
  "If you accept advertising, we use Google AdSense to show ads on this site, which may be personalised. Google may process this data outside your country, including outside South Africa, the EEA, the UK and Switzerland. If you do not accept advertising, we will not load Google ads. You can change this in “Cookie settings”.";

export interface ConsentChoice {
  analytics: boolean;
  advertising: boolean;
}

export interface ConsentRecord extends ConsentChoice {
  v: typeof CONSENT_VERSION;
  t: number;
}

export type TcfSignal =
  | { status: "applies"; reason: "message" | "choice"; tcData: TcfTcData | null }
  | { status: "does-not-apply" }
  | { status: "timeout" }
  | { status: "missing" }
  | { status: "unprompted" };

export interface TcfTcData {
  gdprApplies?: boolean;
  eventStatus?: string;
  cmpStatus?: string;
  tcString?: string;
  listenerId?: number;
  /** IAB ping field. "visible" means Google's message is already on screen. */
  displayStatus?: string;
  purpose?: { consents?: Record<string, boolean> };
  vendor?: { consents?: Record<string, boolean> };
}

export type TcfApi = (
  command: string,
  version: number,
  callback: (tcData: TcfTcData | null, success: boolean) => void,
  listenerId?: number
) => void;

interface GoogleFcMessage {
  proceed: (allow: boolean) => void;
}

interface ConsentGate {
  decision: "tcf" | "custom" | null;
  pendingMessage: GoogleFcMessage | null;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __tcfapi?: TcfApi;
    googlefc?: {
      callbackQueue?: unknown[];
      showRevocationMessage?: () => void;
      controlledMessagingFunction?: (message: GoogleFcMessage) => void;
    };
    adsbygoogle?: Record<string, unknown>[];
    __hcConsent?: ConsentGate;
    __hcCommitConsentPath?: (decision: "tcf" | "custom") => void;
  }
}

export const CONSENT_BOOTSTRAP_SCRIPT = `
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.gtag = window.gtag || gtag;
gtag('consent', 'default', {
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
  analytics_storage: 'denied',
  wait_for_update: ${TCF_DETECT_TIMEOUT_MS}
});
gtag('set', 'ads_data_redaction', true);
window.__hcConsent = window.__hcConsent || { decision: null, pendingMessage: null };
window.googlefc = window.googlefc || {};
window.googlefc.callbackQueue = window.googlefc.callbackQueue || [];
window.googlefc.controlledMessagingFunction = function (message) {
  var state = window.__hcConsent;
  if (state.decision === 'tcf') message.proceed(true);
  else if (state.decision === 'custom') message.proceed(false);
  else state.pendingMessage = message;
};
window.__hcCommitConsentPath = function (decision) {
  var state = window.__hcConsent;
  state.decision = decision;
  if (state.pendingMessage && typeof state.pendingMessage.proceed === 'function') {
    state.pendingMessage.proceed(decision === 'tcf');
    state.pendingMessage = null;
  }
};
(function signalGooglefcPresent() {
  if (window.frames['googlefcPresent']) return;
  if (!document.body) {
    setTimeout(signalGooglefcPresent, 0);
    return;
  }
  var iframe = document.createElement('iframe');
  iframe.style.cssText = 'width:0;height:0;border:none;display:none;position:absolute;left:-9999px;';
  iframe.setAttribute('aria-hidden', 'true');
  iframe.tabIndex = -1;
  iframe.name = 'googlefcPresent';
  document.body.appendChild(iframe);
})();
`.trim();

export function commitConsentPath(decision: "tcf" | "custom"): void {
  if (typeof window === "undefined") return;
  if (typeof window.__hcCommitConsentPath === "function") {
    window.__hcCommitConsentPath(decision);
    return;
  }
  window.__hcConsent = window.__hcConsent || { decision: null, pendingMessage: null };
  window.__hcConsent.decision = decision;
  const pending = window.__hcConsent.pendingMessage;
  if (pending && typeof pending.proceed === "function") {
    pending.proceed(decision === "tcf");
    window.__hcConsent.pendingMessage = null;
  }
}

export function readConsent(now = Date.now()): ConsentRecord | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ConsentRecord>;
    if (parsed.v !== CONSENT_VERSION) return null;
    if (typeof parsed.analytics !== "boolean" || typeof parsed.advertising !== "boolean") return null;
    if (typeof parsed.t !== "number" || !Number.isFinite(parsed.t)) return null;
    if (now - parsed.t > CONSENT_MAX_AGE_MS) return null;
    if (parsed.t > now + 60_000) return null;
    return {
      v: CONSENT_VERSION,
      analytics: parsed.analytics,
      advertising: parsed.advertising,
      t: parsed.t,
    };
  } catch {
    return null;
  }
}

export function writeConsent(choice: ConsentChoice, now = Date.now()): ConsentRecord {
  const record: ConsentRecord = {
    v: CONSENT_VERSION,
    analytics: choice.analytics,
    advertising: choice.advertising,
    t: now,
  };
  localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record));
  return record;
}

const ANALYTICS_COOKIE_PREFIXES = ["_ga", "_gid"];
const ADVERTISING_COOKIE_PREFIXES = ["__gads", "__gpi", "__eoi", "GCL_", "FPAU", "FPGCL"];

function cookieNames(): string[] {
  if (typeof document === "undefined" || !document.cookie) return [];
  return document.cookie
    .split(";")
    .map((part) => part.split("=")[0]?.trim() ?? "")
    .filter(Boolean);
}

function expireCookie(name: string): void {
  // Max-Age=0 is "now", and a cookie expiring in the current millisecond is
  // still visible. Max-Age=-1 is already in the past. Browsers expire either.
  const host = window.location.hostname;
  const base = `${name}=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=-1; path=/`;
  document.cookie = base;
  if (!host) return;
  document.cookie = `${base}; domain=${host}`;
  const parts = host.split(".");
  if (parts.length >= 2) {
    document.cookie = `${base}; domain=.${parts.slice(-2).join(".")}`;
  }
}

export function deleteCookiesByPrefix(prefixes: string[]): void {
  if (typeof document === "undefined") return;
  for (const name of cookieNames()) {
    if (prefixes.some((prefix) => name === prefix || name.startsWith(prefix))) {
      expireCookie(name);
    }
  }
}

export function ensureGtagStub(): void {
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== "function") {
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer?.push(arguments);
    };
  }
}

export function updateConsentMode(choice: ConsentChoice): void {
  ensureGtagStub();
  window.gtag?.("consent", "update", {
    analytics_storage: choice.analytics ? "granted" : "denied",
    ad_storage: choice.advertising ? "granted" : "denied",
    ad_user_data: choice.advertising ? "granted" : "denied",
    ad_personalization: choice.advertising ? "granted" : "denied",
  });
}

function insertScript(src: string, marker: string): boolean {
  if (typeof document === "undefined") return false;
  if (document.querySelector(`script[data-hc-tag="${marker}"]`)) return false;
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  script.dataset.hcTag = marker;
  if (marker === "adsense") script.crossOrigin = "anonymous";
  document.head.appendChild(script);
  return true;
}

export function loadGoogleAnalytics(): boolean {
  const inserted = insertScript(GA_SCRIPT_URL, "ga4");
  ensureGtagStub();
  if (inserted) {
    window.gtag?.("js", new Date());
    window.gtag?.("config", GA_MEASUREMENT_ID, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
  }
  return inserted;
}

export function loadAdSense(): boolean {
  return insertScript(ADSENSE_SCRIPT_URL, "adsense");
}

/**
 * Apply a choice. Scripts load only for a granted category. A refused
 * category deletes that category's first-party cookies and does not insert
 * its script. Accepting one category does not grant the other.
 */
export interface ConsentApplyOptions {
  /**
   * The CMP reported `gdprApplies: true` and the visitor is on the v1.1
   * banner (the unprompted fail-safe). AdSense must not load. The banner
   * does not offer the advertising choice; this still forces advertising
   * off if a caller passes it, because there is no TCF string.
   */
  gdprApplies?: boolean;
}

export function applyConsentChoice(choice: ConsentChoice, options: ConsentApplyOptions = {}): void {
  const effective: ConsentChoice = {
    analytics: choice.analytics,
    advertising: options.gdprApplies ? false : choice.advertising,
  };
  updateConsentMode(effective);
  if (effective.analytics) loadGoogleAnalytics();
  else deleteCookiesByPrefix(ANALYTICS_COOKIE_PREFIXES);
  if (effective.advertising) loadAdSense();
  else deleteCookiesByPrefix(ADVERTISING_COOKIE_PREFIXES);
}

const TCF_READY = new Set(["tcloaded", "useractioncomplete"]);

export type TcfEventClass = "message" | "choice" | "outside" | "waiting";

/**
 * Classify one TCF callback.
 *
 * `gdprApplies: true` by itself is "waiting". A prompt exists only when the
 * CMP shows its UI (`cmpuishown`) or returns a non-empty `tcString` together
 * with `tcloaded` / `useractioncomplete`. Anything else keeps waiting until
 * the detection timeout, which then becomes "unprompted".
 */
export function classifyTcfEvent(tcData: TcfTcData | null, success: boolean): TcfEventClass {
  if (!success || !tcData || typeof tcData.gdprApplies !== "boolean") return "waiting";
  if (!tcData.gdprApplies) return "outside";
  if (tcData.eventStatus === "cmpuishown" || tcData.displayStatus === "visible") return "message";
  const tcString = typeof tcData.tcString === "string" ? tcData.tcString.trim() : "";
  if (TCF_READY.has(tcData.eventStatus ?? "") && tcString.length > 0) return "choice";
  return "waiting";
}

/**
 * A Google message that fired before detection is either parked on the
 * bootstrap gate or still sitting in `googlefc.callbackQueue`. Move a queued
 * message onto the gate so a later `commitConsentPath("tcf")` can proceed it.
 */
function adoptAlreadyFiredGoogleMessage(): boolean {
  window.__hcConsent = window.__hcConsent || { decision: null, pendingMessage: null };
  if (window.__hcConsent.pendingMessage) return true;
  const queue = window.googlefc?.callbackQueue;
  if (!Array.isArray(queue)) return false;
  const index = queue.findIndex(
    (entry) =>
      !!entry && typeof entry === "object" && typeof (entry as GoogleFcMessage).proceed === "function"
  );
  if (index < 0) return false;
  const [message] = queue.splice(index, 1) as GoogleFcMessage[];
  window.__hcConsent.pendingMessage = message;
  return true;
}

function watchGoogleMessage(onReady: () => void): () => void {
  const googlefc = (window.googlefc = window.googlefc || {});
  const previous = googlefc.controlledMessagingFunction;
  const wrapped = (message: GoogleFcMessage) => {
    if (typeof previous === "function") {
      previous(message);
    } else {
      window.__hcConsent = window.__hcConsent || { decision: null, pendingMessage: null };
      const state = window.__hcConsent;
      if (state.decision === "tcf") message.proceed(true);
      else if (state.decision === "custom") message.proceed(false);
      else state.pendingMessage = message;
    }
    onReady();
  };
  googlefc.controlledMessagingFunction = wrapped;
  return () => {
    if (window.googlefc?.controlledMessagingFunction === wrapped) {
      window.googlefc.controlledMessagingFunction = previous;
    }
  };
}

function purposeGranted(tcData: TcfTcData, id: number): boolean {
  return tcData.purpose?.consents?.[String(id)] === true;
}

/**
 * Map a TCF TCData object onto the two HubCentral categories.
 *
 * Google's documented integration only specifies when a purpose denial forces
 * a Consent Mode signal to denied (purpose 1 → ad_storage and ad_user_data,
 * purposes 3 or 4 → ad_personalization, purpose 7 → ad_user_data). Google does
 * not define analytics_storage. We grant a category only when every signal it
 * needs is an explicit consent:
 *
 * - analytics: Google vendor 755, purpose 1 (store/access) and purpose 8
 *   (measure content). Analytics is Google, so a refused vendor 755 blocks it.
 * - advertising: Google vendor 755, purpose 1, purposes 3 and 4 (personalised
 *   ads), and purpose 7 (measure ads, required before ad_user_data can be
 *   granted). Personalised ads are what v1.1 "Accept advertising" allows.
 *   A limited or non-personalised signal does not load AdSense.
 *
 * Until `tcloaded` or `useractioncomplete`, both stay denied, including while
 * the CMP UI is showing (`cmpuishown`).
 */
export function choiceFromTcf(tcData: TcfTcData): ConsentChoice {
  if (tcData.gdprApplies !== true || !TCF_READY.has(tcData.eventStatus ?? "")) {
    return { analytics: false, advertising: false };
  }
  const google = tcData.vendor?.consents?.[GOOGLE_VENDOR_ID] === true;
  const analytics = google && purposeGranted(tcData, 1) && purposeGranted(tcData, 8);
  const advertising =
    google &&
    purposeGranted(tcData, 1) &&
    purposeGranted(tcData, 3) &&
    purposeGranted(tcData, 4) &&
    purposeGranted(tcData, 7);
  return { analytics, advertising };
}

export function detectTcfRegion(timeoutMs = TCF_DETECT_TIMEOUT_MS): Promise<TcfSignal> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve({ status: "missing" });
      return;
    }

    let settled = false;
    let poll = 0;
    let timer = 0;
    let listenerId: number | undefined;
    let sawGdprApplies = false;
    let restoreMessaging = () => {};

    const finish = (signal: TcfSignal) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.clearInterval(poll);
      restoreMessaging();
      if (listenerId != null && typeof window.__tcfapi === "function") {
        try {
          window.__tcfapi("removeEventListener", 2, () => {}, listenerId);
        } catch {
          // The CMP went away. The decision already stuck.
        }
      }
      resolve(signal);
    };

    const consider = (tcData: TcfTcData | null, success: boolean) => {
      if (settled) return;
      if (tcData && typeof tcData.listenerId === "number") listenerId = tcData.listenerId;
      if (success && tcData?.gdprApplies === true) sawGdprApplies = true;
      const kind = classifyTcfEvent(tcData, success);
      if (kind === "waiting") return;
      if (kind === "outside") {
        finish({ status: "does-not-apply" });
        return;
      }
      finish({ status: "applies", reason: kind, tcData });
    };

    const readPing = (ping: TcfTcData | null, success?: boolean) => {
      if (settled || success === false || !ping) return;
      consider(ping, true);
    };

    const listen = (api: TcfApi) => {
      // addEventListener invokes its callback immediately with the current TC
      // data, so a signal that arrived before this call is not missed.
      try {
        api("addEventListener", 2, consider);
      } catch {
        // getTCData and ping below are the other reads of current state.
      }
      try {
        api("getTCData", 2, consider);
      } catch {
        // Ping and the timeout cover a broken getTCData.
      }
      try {
        api("ping", 2, readPing);
      } catch {
        // Timeout or missing covers a CMP with no ping.
      }
    };

    if (adoptAlreadyFiredGoogleMessage()) {
      finish({ status: "applies", reason: "message", tcData: null });
      return;
    }

    restoreMessaging = watchGoogleMessage(() => {
      finish({ status: "applies", reason: "message", tcData: null });
    });

    timer = window.setTimeout(() => {
      if (sawGdprApplies) {
        finish({ status: "unprompted" });
        return;
      }
      finish(typeof window.__tcfapi === "function" ? { status: "timeout" } : { status: "missing" });
    }, timeoutMs);

    poll = window.setInterval(() => {
      if (typeof window.__tcfapi === "function") {
        window.clearInterval(poll);
        listen(window.__tcfapi);
      }
    }, 50);

    if (typeof window.__tcfapi === "function") {
      window.clearInterval(poll);
      listen(window.__tcfapi);
    }
  });
}

export function subscribeTcfConsent(onData: (tcData: TcfTcData) => void): () => void {
  const api = window.__tcfapi;
  if (typeof api !== "function") return () => {};
  let listenerId: number | undefined;
  api("addEventListener", 2, (tcData, success) => {
    if (!success || !tcData || tcData.gdprApplies !== true) return;
    if (typeof tcData.listenerId === "number") listenerId = tcData.listenerId;
    onData(tcData);
  });
  return () => {
    if (listenerId == null || typeof window.__tcfapi !== "function") return;
    window.__tcfapi("removeEventListener", 2, () => {}, listenerId);
  };
}

export function openGooglePrivacySettings(): void {
  const invoke = () => {
    if (typeof window.googlefc?.showRevocationMessage === "function") {
      window.googlefc.showRevocationMessage();
      return true;
    }
    return false;
  };
  if (invoke()) return;
  window.googlefc = window.googlefc || {};
  window.googlefc.callbackQueue = window.googlefc.callbackQueue || [];
  window.googlefc.callbackQueue.push({
    CONSENT_API_READY: () => {
      window.googlefc?.showRevocationMessage?.();
    },
  });
}
