/**
 * @vitest-environment happy-dom
 */
import { act, createElement } from "react";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { ConsentProvider } from "./ConsentProvider";

const PLACEHOLDERS = "[Cookie notice] [Privacy notice]";
const AD_BUTTON = "Accept advertising";
const AD_CHECKBOX = "Advertising (personalised Google ads)";

function resetGlobals() {
  localStorage.clear();
  window.__tcfapi = undefined;
  window.__hcConsent = undefined;
  window.googlefc = undefined;
  document.head.querySelectorAll("script[data-hc-tag]").forEach((node) => node.remove());
}

function installApi(kind: "unprompted" | "does-not-apply") {
  const gdprApplies = kind === "unprompted";
  window.__tcfapi = (command, _version, callback) => {
    if (command === "removeEventListener") return;
    const data = {
      gdprApplies,
      eventStatus: "tcloaded" as const,
      tcString: "",
      cmpStatus: "loaded",
      displayStatus: "hidden",
      listenerId: 4,
      purpose: { consents: {} },
      vendor: { consents: {} },
    };
    if (command === "ping") {
      callback({ gdprApplies, displayStatus: "hidden", cmpStatus: "loaded" }, true);
      return;
    }
    if (command === "addEventListener" || command === "getTCData") callback(data, true);
  };
}

function buttonLabels() {
  return [...document.querySelectorAll("button")].map((button) => button.textContent?.trim() ?? "");
}

function checkboxLabels() {
  return [...document.querySelectorAll("input[type='checkbox']")].map((input) =>
    (input.closest("label")?.textContent ?? "").replace(/\s+/g, " ").trim()
  );
}

/** Buttons and inputs in DOM order. Omitted controls cannot be focused. */
function tabStops() {
  return [...document.querySelectorAll("button, input, a, select, textarea, [tabindex]")].flatMap(
    (element) => {
      if (element.getAttribute("tabindex") === "-1") return [];
      if ("disabled" in element && (element as HTMLButtonElement).disabled) return [];
      if (element instanceof HTMLInputElement) {
        const label = (element.closest("label")?.textContent ?? element.type).replace(/\s+/g, " ").trim();
        return [`checkbox:${label}`];
      }
      return [element.textContent?.replace(/\s+/g, " ").trim() ?? ""];
    }
  );
}

async function waitForBanner() {
  const start = Date.now();
  while (Date.now() - start < 4000) {
    if (document.querySelector("[data-testid=consent-banner]")) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("banner did not appear");
}

describe("v1.1 advertising controls", () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
    resetGlobals();
  });

  async function mount(kind: "unprompted" | "does-not-apply" | "missing") {
    if (root) {
      await act(async () => {
        root?.unmount();
      });
      container?.remove();
      root = null;
      container = null;
    }
    resetGlobals();
    if (kind !== "missing") installApi(kind);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root?.render(createElement(ConsentProvider, null, createElement("main", null, "page")));
    });
    await waitForBanner();
  }

  function click(name: string) {
    const button = [...document.querySelectorAll("button")].find(
      (element) => element.textContent?.trim() === name
    );
    if (!button) throw new Error(`no button ${name}`);
    act(() => {
      (button as HTMLButtonElement).click();
    });
  }

  it("omits advertising controls when gdprApplies is true and keeps them when it is false or absent", async () => {
    await mount("unprompted");
    expect(buttonLabels()).toEqual(
      expect.arrayContaining(["“Cookie settings”", "Accept analytics", "Reject all", "Manage"])
    );
    expect(buttonLabels()).not.toContain(AD_BUTTON);
    expect(checkboxLabels()).toEqual([]);
    expect(tabStops()).not.toContain(AD_BUTTON);
    expect(document.body.textContent).toContain(PLACEHOLDERS);
    expect(document.querySelector("[aria-hidden]")).toBeNull();

    click("Manage");
    expect(checkboxLabels()).toEqual(["Analytics"]);
    expect(buttonLabels()).not.toContain(AD_BUTTON);
    expect(tabStops().some((stop) => stop.includes("Advertising"))).toBe(false);
    expect(document.body.textContent).toContain(PLACEHOLDERS);

    click("Save choices");
    expect(JSON.parse(localStorage.getItem("hc_consent") ?? "{}").advertising).toBe(false);
    expect(document.querySelector("script[data-hc-tag='adsense']")).toBeNull();

    await mount("does-not-apply");
    expect(buttonLabels()).toContain(AD_BUTTON);
    expect(tabStops()).toContain(AD_BUTTON);
    expect(document.body.textContent).toContain(PLACEHOLDERS);
    click("Manage");
    expect(checkboxLabels()).toContain(AD_CHECKBOX);
    expect(tabStops()).toContain(`checkbox:${AD_CHECKBOX}`);

    await mount("missing");
    expect(buttonLabels()).toContain(AD_BUTTON);
    expect(tabStops()).toContain(AD_BUTTON);
    expect(document.body.textContent).toContain(PLACEHOLDERS);
    click("Manage");
    expect(checkboxLabels()).toContain(AD_CHECKBOX);
    expect(tabStops()).toContain(`checkbox:${AD_CHECKBOX}`);
  }, 10000);
});
