import { afterEach, describe, expect, it, vi } from "vitest";

describe("SITE_URL", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each([
    ["", "https://dn-fitlog.vercel.app"],
    ["https://exemplo.test/", "https://exemplo.test"],
  ])("com NEXT_PUBLIC_SITE_URL=%j, usa %s", async (value, expected) => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", value);
    vi.resetModules();
    expect((await import("@/lib/site")).SITE_URL).toBe(expected);
  });
});
