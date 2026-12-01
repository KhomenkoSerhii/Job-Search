// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { buildSteps } from "@/lib/tour/steps";
import uk from "@/lib/i18n/uk";
import en from "@/lib/i18n/en";

// Stand-in translator: echoes the key so assertions can check which key each
// step pulled without depending on the real dictionaries' wording.
const echo = (key: string) => key;

const ALL_ANCHORS = `
  <div data-tour="lang"></div>
  <button data-tour-tab="inbox"></button>
  <button data-tour-tab="board"></button>
  <button data-tour-tab="search"></button>
  <button data-tour-tab="monitor"></button>
  <button data-tour="resources"></button>
  <button data-tour="settings"></button>
  <a data-tour="feedback"></a>
`;

describe("buildSteps", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("builds all 9 steps when every anchor is in the DOM", () => {
    document.body.innerHTML = ALL_ANCHORS;
    const steps = buildSteps(echo);

    expect(steps).toHaveLength(9);
    expect(steps.map((s) => s.element)).toEqual([
      undefined,
      '[data-tour="lang"]',
      '[data-tour-tab="inbox"]',
      '[data-tour-tab="board"]',
      '[data-tour-tab="search"]',
      '[data-tour-tab="monitor"]',
      '[data-tour="resources"]',
      '[data-tour="settings"]',
      '[data-tour="feedback"]',
    ]);
  });

  it("translates title and description through the translator", () => {
    document.body.innerHTML = ALL_ANCHORS;
    const [welcome, lang] = buildSteps(echo);

    expect(welcome.popover?.title).toBe("tour.welcome.title");
    expect(welcome.popover?.description).toBe("tour.welcome.body");
    expect(lang.popover?.title).toBe("tour.lang.title");
    expect(lang.popover?.description).toBe("tour.lang.body");
  });

  it("keeps the centered welcome step anchorless", () => {
    document.body.innerHTML = ALL_ANCHORS;
    const [welcome] = buildSteps(echo);

    expect(welcome.element).toBeUndefined();
    expect("element" in welcome).toBe(false);
  });

  it("drops steps whose anchor is missing instead of breaking the tour", () => {
    document.body.innerHTML = '<div data-tour="lang"></div><button data-tour="settings"></button>';
    const steps = buildSteps(echo);

    // welcome (anchorless) + lang + settings
    expect(steps).toHaveLength(3);
    expect(steps.map((s) => s.element)).toEqual([
      undefined,
      '[data-tour="lang"]',
      '[data-tour="settings"]',
    ]);
  });

  it("returns only the welcome step when no anchor exists", () => {
    const steps = buildSteps(echo);

    expect(steps).toHaveLength(1);
    expect(steps[0].popover?.title).toBe("tour.welcome.title");
  });

  it("gives every anchored step a placement so popovers do not cover the target", () => {
    document.body.innerHTML = ALL_ANCHORS;
    const anchored = buildSteps(echo).filter((s) => s.element);

    expect(anchored).toHaveLength(8);
    for (const step of anchored) {
      expect(step.popover?.side).toBeDefined();
      expect(step.popover?.align).toBeDefined();
    }
  });
});

describe("tour translations", () => {
  // Collect the keys buildSteps actually asks for, so this stays correct if the
  // step list changes — no hardcoded key list to forget to update.
  function requestedKeys(): string[] {
    document.body.innerHTML = ALL_ANCHORS;
    const keys: string[] = [];
    buildSteps((key) => {
      keys.push(key);
      return key;
    });
    return keys;
  }

  it("has every step key translated in both dictionaries", () => {
    const keys = requestedKeys();
    expect(keys.length).toBeGreaterThan(0);

    for (const key of keys) {
      expect(uk[key], `missing uk translation: ${key}`).toBeTruthy();
      expect(en[key], `missing en translation: ${key}`).toBeTruthy();
    }
  });

  it("has the tour chrome labels in both dictionaries", () => {
    for (const key of ["tour.start", "tour.next", "tour.prev", "tour.done", "tour.progress"]) {
      expect(uk[key], `missing uk translation: ${key}`).toBeTruthy();
      expect(en[key], `missing en translation: ${key}`).toBeTruthy();
    }
  });

  it("keeps driver.js progress placeholders intact in both dictionaries", () => {
    // driver.js substitutes {{current}}/{{total}} itself; the app's interpolate()
    // only touches single braces, so these must survive untranslated.
    for (const dict of [uk, en]) {
      expect(dict["tour.progress"]).toContain("{{current}}");
      expect(dict["tour.progress"]).toContain("{{total}}");
    }
  });

  it("no longer ships the replaced onboarding banner keys", () => {
    for (const dict of [uk, en]) {
      expect(Object.keys(dict).filter((k) => k.startsWith("onboarding."))).toEqual([]);
    }
  });
});
