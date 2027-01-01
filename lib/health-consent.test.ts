import { describe, expect, it } from "vitest";
import { clearCutoff } from "@/lib/clear-request";
import { consentTime, hasHealthConsent } from "@/lib/health-consent";

describe("hasHealthConsent", () => {
  it("só com a data do consentimento os dados de saúde podem ser gravados", () => {
    expect(hasHealthConsent({ healthConsentAt: new Date() })).toBe(true);
    expect(hasHealthConsent({ healthConsentAt: null })).toBe(false);
    // a conta ainda sem a linha de ajustes também não grava
    expect(hasHealthConsent(undefined)).toBe(false);
  });
});

describe("consentTime", () => {
  const MINUTE = 60_000;
  const HOUR = 60 * MINUTE;
  const NOW = Date.UTC(2026, 11, 10, 12);

  it("com sinal, é a hora em que chegou", () => {
    expect(consentTime({ requestedAt: NOW, sentAt: NOW }, NOW)).toBe(NOW);
  });

  it("depois de esperar, é a hora em que foi dada, mesmo com o relógio do aparelho errado", () => {
    for (const skew of [0, -3 * HOUR, 20 * HOUR]) {
      const sentAt = NOW + skew;
      expect(consentTime({ requestedAt: sentAt - 2 * HOUR, sentAt }, NOW)).toBe(NOW - 2 * HOUR);
    }
  });

  it("nunca fica no futuro, nem com o relógio acertado durante a espera", () => {
    expect(consentTime({ requestedAt: NOW + 5 * HOUR, sentAt: NOW + 5 * HOUR }, NOW)).toBe(NOW);
    expect(consentTime({ requestedAt: NOW + 5 * HOUR, sentAt: NOW }, NOW)).toBe(NOW);
  });

  it("uma espera absurda ainda dá uma data válida", () => {
    expect(consentTime({ requestedAt: NOW, sentAt: 1e300 }, NOW)).toBe(0);
  });

  it("a demora do envio não a deixa mais nova que a retirada pedida segundos depois", () => {
    const given = NOW - 2 * HOUR;
    // dez segundos para a autorização chegar, e a retirada logo em seguida
    const saved = consentTime({ requestedAt: given, sentAt: NOW }, NOW + 10_000);
    const cutoff = clearCutoff({ requestedAt: given + 3000, sentAt: NOW + 10_000 }, NOW + 10_100);
    expect(saved).toBeLessThanOrEqual(cutoff!);
  });
});
