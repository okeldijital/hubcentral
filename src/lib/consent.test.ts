/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ADVERTISING_NOTICE,
  ADSENSE_SCRIPT_URL,
  BANNER_BODY,
  COOKIE_POLICY_URL,
  FAILSAFE_ADSENSE_LINE,
  FAILSAFE_BANNER_BODY,
  PRIVACY_POLICY_URL,
  CMP_SCRIPT_URL,
  CONSENT_BOOTSTRAP_SCRIPT,
  CONSENT_MAX_AGE_MS,
  CONSENT_STORAGE_KEY,
  GA_SCRIPT_URL,
  TCF_DETECT_TIMEOUT_MS,
  applyConsentChoice,
  choiceFromTcf,
  classifyTcfEvent,
  commitConsentPath,
  detectTcfRegion,
  readConsent,
  writeConsent,
  type TcfTcData,
} from "./consent";

const GA_HOST = "www.googletagmanager.com/gtag/js";
const ADS_HOST = "pagead2.googlesyndication.com/pagead/js/adsbygoogle.js";

function scriptSrcs(): string[] {
  return [...document.querySelectorAll("script")].map((script) => script.src).filter(Boolean);
}

function grantedTcf(overrides: Partial<TcfTcData> = {}): TcfTcData {
  return {
    gdprApplies: true,
    eventStatus: "useractioncomplete",
    purpose: { consents: { "1": true, "3": true, "4": true, "7": true, "8": true } },
    vendor: { consents: { "755": true } },
    ...overrides,
  };
}

afterEach(() => {
  localStorage.clear();
  document.head.innerHTML = "";
  document.body.innerHTML = "";
  document.cookie.split(";").forEach((part) => {
    const name = part.split("=")[0]?.trim();
    if (name) document.cookie = `${name}=; Max-Age=0; path=/`;
  });
  delete window.__tcfapi;
  delete window.__hcConsent;
  delete window.__hcCommitConsentPath;
  delete window.googlefc;
  delete window.gtag;
  delete window.dataLayer;
});

describe("consent bootstrap", () => {
  it("defaults every Consent Mode v2 signal to denied and does not reference tag urls", () => {
    expect(CONSENT_BOOTSTRAP_SCRIPT).toContain("ad_storage: 'denied'");
    expect(CONSENT_BOOTSTRAP_SCRIPT).toContain("ad_user_data: 'denied'");
    expect(CONSENT_BOOTSTRAP_SCRIPT).toContain("ad_personalization: 'denied'");
    expect(CONSENT_BOOTSTRAP_SCRIPT).toContain("analytics_storage: 'denied'");
    expect(CONSENT_BOOTSTRAP_SCRIPT).toContain(`wait_for_update: ${TCF_DETECT_TIMEOUT_MS}`);
    expect(CONSENT_BOOTSTRAP_SCRIPT).not.toContain(GA_SCRIPT_URL);
    expect(CONSENT_BOOTSTRAP_SCRIPT).not.toContain(ADSENSE_SCRIPT_URL);
    expect(TCF_DETECT_TIMEOUT_MS).toBe(1500);
    expect(CMP_SCRIPT_URL).toBe(
      "https://fundingchoicesmessages.google.com/i/pub-4055253888470166?ers=1"
    );
  });

  it("uses the v1.1 banner sentence verbatim", () => {
    expect(BANNER_BODY).toBe(
      "We use cookies on HubCentral. If you accept, we use Google Analytics to understand how the site is used, and Google AdSense to show ads, which may be personalised. Google may process this data outside your country, including outside South Africa, the EEA, the UK and Switzerland. We ask for your consent before using non-essential cookies. You can accept analytics, accept advertising, reject all, or manage your choices. You can change your mind at any time in “Cookie settings”."
    );
  });

  it("uses the approved fail-safe banner paragraph", () => {
    expect(FAILSAFE_ADSENSE_LINE).toBe(
      "HubCentral also uses Google AdSense to show ads, but advertising is switched off while our consent tool is unavailable."
    );
    expect(FAILSAFE_BANNER_BODY).toBe(
      "We use cookies on HubCentral. If you accept, we use Google Analytics to understand how the site is used. HubCentral also uses Google AdSense to show ads, but advertising is switched off while our consent tool is unavailable. Google may process this data outside your country, including outside South Africa, the EEA, the UK and Switzerland. We ask for your consent before using non-essential cookies. You can accept analytics, reject all, or manage your choices. You can change your mind at any time in “Cookie settings”."
    );
    expect(FAILSAFE_BANNER_BODY).toContain(FAILSAFE_ADSENSE_LINE);
    expect(FAILSAFE_BANNER_BODY).not.toContain("and Google AdSense to show ads, which may be personalised");
    expect(ADVERTISING_NOTICE).toBe(
      "If you accept advertising, we use Google AdSense to show ads on this site, which may be personalised. Google may process this data outside your country, including outside South Africa, the EEA, the UK and Switzerland. If you do not accept advertising, we will not load Google ads. You can change this in “Cookie settings”."
    );
  });

  it("points cookie and privacy notices at the corporate policy pages", () => {
    expect(COOKIE_POLICY_URL).toBe("https://okeldijital.africa/cookie-policy.html");
    expect(PRIVACY_POLICY_URL).toBe("https://okeldijital.africa/privacy-policy.html");
  });
});

describe("TCF event classification", () => {
  it("keeps waiting when gdprApplies is true and no prompt signal is present", () => {
    expect(classifyTcfEvent({ gdprApplies: true }, true)).toBe("waiting");
    expect(classifyTcfEvent({ gdprApplies: true, eventStatus: "tcloaded", tcString: "" }, true)).toBe(
      "waiting"
    );
    expect(classifyTcfEvent({ gdprApplies: true, eventStatus: "useractioncomplete" }, true)).toBe(
      "waiting"
    );
  });

  it("treats cmpuishown as a displayed Google message", () => {
    expect(classifyTcfEvent({ gdprApplies: true, eventStatus: "cmpuishown" }, true)).toBe("message");
  });

  it("treats a tcString with tcloaded or useractioncomplete as an existing choice", () => {
    expect(
      classifyTcfEvent({ gdprApplies: true, eventStatus: "tcloaded", tcString: "CPxxxx" }, true)
    ).toBe("choice");
    expect(
      classifyTcfEvent(
        { gdprApplies: true, eventStatus: "useractioncomplete", tcString: "CPxxxx" },
        true
      )
    ).toBe("choice");
  });
});

describe("TCF detection", () => {
  it("treats a displayed Google message as the TCF path", async () => {
    const tcData = { gdprApplies: true, eventStatus: "cmpuishown" };
    window.__tcfapi = (command, _version, callback) => {
      if (command === "addEventListener" || command === "getTCData") {
        callback(tcData, true);
      }
    };
    await expect(detectTcfRegion(200)).resolves.toEqual({
      status: "applies",
      reason: "message",
      tcData,
    });
  });

  it("treats a completed tcString as the TCF path without waiting out the timeout", async () => {
    const tcData = {
      gdprApplies: true,
      eventStatus: "useractioncomplete",
      tcString: "CPxxxx",
    };
    window.__tcfapi = (command, _version, callback) => {
      if (command === "addEventListener" || command === "getTCData") {
        callback(tcData, true);
      }
    };
    await expect(detectTcfRegion(500)).resolves.toEqual({
      status: "applies",
      reason: "choice",
      tcData,
    });
  });

  it("treats a Google message parked before detection as the TCF prompt", async () => {
    const proceed = vi.fn();
    window.__hcConsent = { decision: null, pendingMessage: { proceed } };
    window.googlefc = {
      callbackQueue: [],
      controlledMessagingFunction(message) {
        const state = window.__hcConsent!;
        if (state.decision === "tcf") message.proceed(true);
        else if (state.decision === "custom") message.proceed(false);
        else state.pendingMessage = message;
      },
    };
    window.__hcCommitConsentPath = (decision) => {
      const state = window.__hcConsent!;
      state.decision = decision;
      state.pendingMessage?.proceed(decision === "tcf");
      state.pendingMessage = null;
    };
    window.__tcfapi = (command, _version, callback) => {
      if (command === "addEventListener" || command === "getTCData" || command === "ping") {
        callback({ gdprApplies: true, eventStatus: "tcloaded", tcString: "" }, true);
      }
    };

    await expect(detectTcfRegion(500)).resolves.toEqual({
      status: "applies",
      reason: "message",
      tcData: null,
    });
    commitConsentPath("tcf");
    expect(proceed).toHaveBeenCalledWith(true);
    expect(window.__hcConsent?.decision).toBe("tcf");
  });

  it("treats a queued googlefc message as the TCF prompt", async () => {
    const proceed = vi.fn();
    window.__hcConsent = { decision: null, pendingMessage: null };
    window.googlefc = { callbackQueue: [{ proceed }] };
    window.__hcCommitConsentPath = (decision) => {
      const state = window.__hcConsent!;
      state.decision = decision;
      state.pendingMessage?.proceed(decision === "tcf");
      state.pendingMessage = null;
    };
    window.__tcfapi = (command, _version, callback) => {
      if (command === "addEventListener" || command === "getTCData" || command === "ping") {
        callback({ gdprApplies: true, eventStatus: "tcloaded", tcString: "" }, true);
      }
    };

    await expect(detectTcfRegion(500)).resolves.toMatchObject({
      status: "applies",
      reason: "message",
    });
    commitConsentPath("tcf");
    expect(proceed).toHaveBeenCalledWith(true);
  });

  it("reads a visible CMP from ping when the TC string is still empty", async () => {
    window.__tcfapi = (command, _version, callback) => {
      if (command === "ping") {
        callback({ gdprApplies: true, displayStatus: "visible", cmpStatus: "loaded" }, true);
        return;
      }
      if (command === "addEventListener" || command === "getTCData") {
        callback({ gdprApplies: true, eventStatus: "tcloaded", tcString: "" }, true);
      }
    };
    await expect(detectTcfRegion(500)).resolves.toMatchObject({
      status: "applies",
      reason: "message",
    });
  });

  it("shows the fail-safe when gdprApplies is true but no string or message arrives", async () => {
    window.__tcfapi = (command, _version, callback) => {
      if (command === "addEventListener" || command === "getTCData") {
        callback({ gdprApplies: true, eventStatus: "tcloaded", tcString: "" }, true);
      }
    };
    await expect(detectTcfRegion(40)).resolves.toEqual({ status: "unprompted" });
  });

  it("counts a googlefc message callback during the wait as the prompt", async () => {
    window.__tcfapi = (command, _version, callback) => {
      if (command === "addEventListener" || command === "getTCData") {
        callback({ gdprApplies: true }, true);
      }
    };
    const pending = detectTcfRegion(500);
    window.googlefc?.controlledMessagingFunction?.({ proceed: vi.fn() });
    await expect(pending).resolves.toEqual({
      status: "applies",
      reason: "message",
      tcData: null,
    });
  });

  it("suppresses a Google message that arrives after the unprompted banner", async () => {
    window.__hcConsent = { decision: null, pendingMessage: null };
    window.googlefc = {
      callbackQueue: [],
      controlledMessagingFunction(message) {
        const state = window.__hcConsent!;
        if (state.decision === "tcf") message.proceed(true);
        else if (state.decision === "custom") message.proceed(false);
        else state.pendingMessage = message;
      },
    };
    window.__hcCommitConsentPath = (decision) => {
      const state = window.__hcConsent!;
      state.decision = decision;
      state.pendingMessage?.proceed(decision === "tcf");
      state.pendingMessage = null;
    };
    window.__tcfapi = (command, _version, callback) => {
      if (command === "addEventListener" || command === "getTCData") {
        callback({ gdprApplies: true, eventStatus: "tcloaded" }, true);
      }
    };

    await expect(detectTcfRegion(40)).resolves.toEqual({ status: "unprompted" });
    commitConsentPath("custom");
    const proceed = vi.fn();
    window.googlefc.controlledMessagingFunction?.({ proceed });
    expect(proceed).toHaveBeenCalledWith(false);
    expect(window.__hcConsent?.decision).toBe("custom");
    const srcs = scriptSrcs().join(" ");
    expect(srcs).not.toContain(GA_HOST);
    expect(srcs).not.toContain(ADS_HOST);
  });

  it("treats gdprApplies false as the custom-banner path", async () => {
    window.__tcfapi = (command, _version, callback) => {
      if (command === "addEventListener" || command === "getTCData") {
        callback({ gdprApplies: false, eventStatus: "tcloaded" }, true);
      }
    };
    await expect(detectTcfRegion(200)).resolves.toEqual({ status: "does-not-apply" });
  });

  it("times out when the API never reports gdprApplies", async () => {
    window.__tcfapi = () => {};
    await expect(detectTcfRegion(30)).resolves.toEqual({ status: "timeout" });
  });

  it("reports missing when __tcfapi never appears", async () => {
    await expect(detectTcfRegion(30)).resolves.toEqual({ status: "missing" });
  });

  it("lets Google's message proceed only on the TCF path", () => {
    const proceed = vi.fn();
    window.__hcConsent = { decision: null, pendingMessage: { proceed } };
    window.__hcCommitConsentPath = (decision) => {
      window.__hcConsent!.decision = decision;
      window.__hcConsent!.pendingMessage?.proceed(decision === "tcf");
      window.__hcConsent!.pendingMessage = null;
    };
    commitConsentPath("custom");
    expect(proceed).toHaveBeenCalledWith(false);
    window.__hcConsent = { decision: null, pendingMessage: { proceed } };
    commitConsentPath("tcf");
    expect(proceed).toHaveBeenCalledWith(true);
  });
});

describe("tag loading", () => {
  it("loads neither tag before a grant", () => {
    applyConsentChoice({ analytics: false, advertising: false });
    const srcs = scriptSrcs().join(" ");
    expect(srcs).not.toContain(GA_HOST);
    expect(srcs).not.toContain(ADS_HOST);
  });

  it("loads only GA4 after analytics is granted", () => {
    applyConsentChoice({ analytics: true, advertising: false });
    const srcs = scriptSrcs();
    expect(srcs).toContain(GA_SCRIPT_URL);
    expect(srcs.join(" ")).not.toContain(ADS_HOST);
    const update = window.dataLayer?.find(
      (entry) =>
        Array.isArray(entry) === false &&
        typeof entry === "object" &&
        entry !== null
    );
    const flat = JSON.stringify(window.dataLayer);
    expect(flat).toContain("analytics_storage");
    expect(flat).toContain("granted");
    expect(update).toBeDefined();
  });

  it("loads only AdSense after advertising is granted", () => {
    applyConsentChoice({ analytics: false, advertising: true });
    const srcs = scriptSrcs();
    expect(srcs).toContain(ADSENSE_SCRIPT_URL);
    expect(srcs.join(" ")).not.toContain(GA_HOST);
  });

  it("does not load tags for a TCF ui that is still showing", () => {
    const choice = choiceFromTcf({ gdprApplies: true, eventStatus: "cmpuishown" });
    expect(choice).toEqual({ analytics: false, advertising: false });
  });

  it("does not load tags for an unprompted gdprApplies signal", () => {
    const choice = choiceFromTcf({ gdprApplies: true, eventStatus: "tcloaded", tcString: "" });
    expect(choice).toEqual({ analytics: false, advertising: false });
    applyConsentChoice(choice);
    const srcs = scriptSrcs().join(" ");
    expect(srcs).not.toContain(GA_HOST);
    expect(srcs).not.toContain(ADS_HOST);
  });

  it("never loads AdSense on the v1.1 path when gdprApplies is true", () => {
    applyConsentChoice({ analytics: true, advertising: true }, { gdprApplies: true });
    const srcs = scriptSrcs();
    expect(srcs).toContain(GA_SCRIPT_URL);
    expect(srcs.join(" ")).not.toContain(ADS_HOST);
    expect(JSON.stringify(window.dataLayer)).toContain('"ad_storage":"denied"');
  });

  it("does not load GA4 when analytics purposes are granted but vendor 755 is refused", () => {
    const choice = choiceFromTcf(
      grantedTcf({
        purpose: { consents: { "1": true, "8": true } },
        vendor: { consents: { "755": false } },
      })
    );
    expect(choice).toEqual({ analytics: false, advertising: false });
    applyConsentChoice(choice);
    const srcs = scriptSrcs().join(" ");
    expect(srcs).not.toContain(GA_HOST);
    expect(srcs).not.toContain(ADS_HOST);
  });

  it("loads both tags only when the TCF grant covers both categories", () => {
    applyConsentChoice(choiceFromTcf(grantedTcf()));
    const srcs = scriptSrcs();
    expect(srcs).toContain(GA_SCRIPT_URL);
    expect(srcs).toContain(ADSENSE_SCRIPT_URL);
  });

  it("loads only analytics when advertising purposes are refused", () => {
    const choice = choiceFromTcf(
      grantedTcf({
        purpose: { consents: { "1": true, "8": true } },
        vendor: { consents: { "755": true } },
      })
    );
    expect(choice).toEqual({ analytics: true, advertising: false });
    applyConsentChoice(choice);
    const srcs = scriptSrcs().join(" ");
    expect(srcs).toContain(GA_HOST);
    expect(srcs).not.toContain(ADS_HOST);
  });
});

describe("browser storage", () => {
  it("stores the choice only in localStorage and expires it after six months", () => {
    const now = Date.parse("2026-12-07T12:00:00Z");
    writeConsent({ analytics: true, advertising: false }, now);
    expect(localStorage.getItem(CONSENT_STORAGE_KEY)).toContain('"v":"1.1"');
    expect(document.cookie).not.toContain(CONSENT_STORAGE_KEY);
    expect(readConsent(now + CONSENT_MAX_AGE_MS - 1000)?.analytics).toBe(true);
    expect(readConsent(now + CONSENT_MAX_AGE_MS + 1000)).toBeNull();
  });

  it("deletes analytics cookies when analytics is withdrawn", () => {
    document.cookie = "_ga=1; path=/";
    document.cookie = "_ga_PZWZ2WH48R=1; path=/";
    document.cookie = "__gads=1; path=/";
    applyConsentChoice({ analytics: false, advertising: true });
    expect(document.cookie).not.toContain("_ga=");
    expect(document.cookie).not.toContain("_ga_PZWZ2WH48R");
    expect(document.cookie).toContain("__gads=1");
  });
});
