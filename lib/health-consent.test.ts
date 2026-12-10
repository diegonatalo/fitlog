import { describe, expect, it } from "vitest";
import { hasHealthConsent } from "@/lib/health-consent";

describe("hasHealthConsent", () => {
  it("só com a data do consentimento os dados de saúde podem ser gravados", () => {
    expect(hasHealthConsent({ healthConsentAt: new Date() })).toBe(true);
    expect(hasHealthConsent({ healthConsentAt: null })).toBe(false);
    // a conta ainda sem a linha de ajustes também não grava
    expect(hasHealthConsent(undefined)).toBe(false);
  });
});
