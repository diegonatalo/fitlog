import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// As cores de app/globals.css que o axe não mede (foco) ou que só aparecem com dados (recorde).
const css = readFileSync(join(process.cwd(), "app", "globals.css"), "utf8");

type Rgb = [number, number, number];

const tokens = (selector: string) => {
  const block = css.slice(css.indexOf(`\n${selector} {`)).split("}")[0];
  return (name: string): Rgb => {
    const hex = new RegExp(`--${name}: #([0-9a-f]{6});`).exec(block)![1];
    return [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as Rgb;
  };
};

const luminance = (color: Rgb) => {
  const [r, g, b] = color.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (a: Rgb, b: Rgb) => {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
};

/** `color` com esta opacidade sobre `under` (as classes `bg-record/15`). */
const over = (color: Rgb, alpha: number, under: Rgb) => color.map((v, i) => v * alpha + under[i] * (1 - alpha)) as Rgb;

describe.each([
  ["claro", ":root"],
  ["escuro", ".dark"],
])("cores do tema %s", (_, selector) => {
  const color = tokens(selector);

  it("recorde tem 4,5:1 nos selos e no botão", () => {
    const record = color("record");
    for (const [alpha, under] of [
      [0.15, color("card")],
      // a linha da série com o mouse em cima (hover:bg-muted/40)
      [0.15, over(color("muted"), 0.4, color("card"))],
      [0.1, color("background")],
    ] as const) {
      expect(contrast(record, over(record, alpha, under))).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(color("record-foreground"), record)).toBeGreaterThanOrEqual(4.5);
  });

  it("anel de foco tem 3:1 contra o cartão e o fundo", () => {
    for (const under of ["card", "background"]) {
      expect(contrast(color("ring"), color(under))).toBeGreaterThanOrEqual(3);
    }
  });
});
