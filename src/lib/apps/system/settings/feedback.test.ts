import { describe, expect, test } from "vitest";
import { FeedbackKind, issue_url } from "./feedback";

const FORMS: Record<string, string> = import.meta.glob("/.github/ISSUE_TEMPLATE/*.yml", { query: "?raw", import: "default", eager: true });
const INFO = { version: "3.12.0", commit: "abc1234" };

describe("issue_url", () => {
  test("opens the OS feature form with the version filled in", () => {
    const url = new URL(issue_url(FeedbackKind.FEATURE, INFO, "desktop"));
    expect(url.pathname).toBe("/lilbunnyrabbit/webos/issues/new");
    expect(url.searchParams.get("template")).toBe("os-feature.yml");
    expect(url.searchParams.get("version")).toBe("3.12.0 (abc1234)");
    expect(url.searchParams.has("platform")).toBe(false);
  });

  test("opens the app proposal form", () => {
    const url = new URL(issue_url(FeedbackKind.PROPOSAL, INFO, "desktop"));
    expect(url.searchParams.get("template")).toBe("proposal.yml");
    expect(url.searchParams.has("platform")).toBe(false);
  });

  test("adds the platform to an OS bug report", () => {
    const url = new URL(issue_url(FeedbackKind.BUG, INFO, "mobile · Chrome"));
    expect(url.searchParams.get("template")).toBe("os-bug.yml");
    expect(url.searchParams.get("platform")).toBe("mobile · Chrome");
  });
});

describe("issue forms", () => {
  test("every kind opens a form that exists, with the fields the URL fills", () => {
    for (const kind of Object.values(FeedbackKind)) {
      const url = new URL(issue_url(kind, INFO, "desktop"));
      const form = FORMS[`/.github/ISSUE_TEMPLATE/${url.searchParams.get("template")}`];
      expect(form, kind).toBeDefined();
      for (const field of url.searchParams.keys()) if (field !== "template") expect(form, `${kind}: ${field}`).toMatch(new RegExp(`^\\s+id: ${field}\\r?$`, "m"));
    }
  });
});
