import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

it("o app instalado acompanha a orientação do aparelho (WCAG 1.3.4)", () => {
  const manifest = JSON.parse(readFileSync(join(process.cwd(), "public", "manifest.webmanifest"), "utf8"));
  expect(["any", undefined]).toContain(manifest.orientation);
});
