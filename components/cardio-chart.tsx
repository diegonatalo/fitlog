import { useState } from "react";
import { ChartLineIcon } from "@phosphor-icons/react";
import type { CardioProfile } from "@/types";
import { compare, estimate } from "@/lib/cardio";
import type { CardioInput, Metric } from "@/lib/cardio";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

type CardioChartProps = {
  input: CardioInput;
  profile: CardioProfile;
};

const W = 320;
const H = 190;
const PAD = { top: 12, right: 12, bottom: 24, left: 38 };
const Y_TICKS = 4;

const METRICS: { value: Metric; label: string; unit: string }[] = [
  { value: "kcal", label: "Calorias", unit: "kcal" },
  { value: "hr", label: "Freq. cardíaca", unit: "bpm" },
];

/**
 * Cor e traço das inclinações de referência; a da pessoa usa a cor dos gráficos, contínua e
 * mais grossa. O traço diferente separa as curvas sem depender só da cor.
 */
const OTHER_DASHES = ["6 3", "2 3", "9 3 2 3", "1 3", "12 4"];

const OTHER_COLORS = [
  "oklch(0.65 0.12 250)",
  "oklch(0.7 0.14 205)",
  "oklch(0.72 0.15 70)",
  "oklch(0.66 0.17 25)",
  "oklch(0.64 0.15 310)",
];

export const CardioChart = ({ input, profile }: CardioChartProps) => {
  const [metric, setMetric] = useState<Metric>("kcal");
  const meta = METRICS.find((m) => m.value === metric) ?? METRICS[0];

  const { curves, speeds } = compare(input, profile, metric);
  const mine = estimate(input, profile);
  const myValue = metric === "kcal" ? mine.kcal : mine.avgHr;

  const values = curves.flatMap((c) => c.points.map((p) => p.value));
  const rawMin = Math.min(...values, myValue);
  const rawMax = Math.max(...values, myValue);
  const step = niceStep((rawMax - rawMin) / Y_TICKS);
  const min = Math.floor(rawMin / step) * step;
  const max = Math.max(Math.ceil(rawMax / step) * step, min + step);
  const ticks: number[] = [];
  for (let v = min; v <= max + 1e-6; v += step) ticks.push(v);

  const lo = speeds[0];
  const hi = speeds[speeds.length - 1];
  const x = (s: number) =>
    PAD.left + ((s - lo) / (hi - lo)) * (W - PAD.left - PAD.right);
  const y = (v: number) =>
    PAD.top + (1 - (v - min) / (max - min)) * (H - PAD.top - PAD.bottom);

  const xLabels = speeds.filter((s) => Number.isInteger(s) && s % 2 === 0);
  let otherIdx = 0;
  const styled = curves.map((c) => {
    const isMine = c.incline === input.inclinePct;
    return {
      ...c,
      isMine,
      color: isMine ? "var(--chart)" : OTHER_COLORS[otherIdx % OTHER_COLORS.length],
      dash: isMine ? undefined : OTHER_DASHES[otherIdx++ % OTHER_DASHES.length],
    };
  });
  // a tabela (alternativa em texto) mostra as velocidades do eixo e a da pessoa
  const tableSpeeds = [...new Set([...xLabels, input.speedKmh])].sort((a, b) => a - b);
  const valueAt = (incline: number, speed: number) => {
    const e = estimate({ ...input, speedKmh: speed, inclinePct: incline }, profile);
    return metric === "kcal" ? e.kcal : e.avgHr;
  };

  return (
    <section className="rounded-[26px] border border-border bg-card p-[18px]">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
          <ChartLineIcon size={18} /> Comparar
        </h2>
        <div
          role="group"
          aria-label="Métrica do gráfico"
          className="flex gap-0.5 rounded-[12px] bg-background p-1 text-xs"
        >
          {METRICS.map((m) => (
            <button
              key={m.value}
              onClick={() => setMetric(m.value)}
              aria-pressed={metric === m.value}
              className={cn(
                "h-8 rounded-[9px] px-3 transition-colors",
                metric === m.value
                  ? "bg-muted font-extrabold text-foreground"
                  : "font-semibold text-muted-foreground hover:text-foreground",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${meta.label} por velocidade em cada inclinação. Sua sessão: ${formatNumber(myValue)} ${meta.unit} a ${formatNumber(input.speedKmh)} km/h com ${formatNumber(input.inclinePct)}% de inclinação.`}
        className="h-auto w-full overflow-visible"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(t)}
              y2={y(t)}
              stroke="var(--border)"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 6}
              y={y(t)}
              textAnchor="end"
              dominantBaseline="middle"
              className="fill-muted-foreground font-mono"
              fontSize={9}
            >
              {formatNumber(Math.round(t))}
            </text>
          </g>
        ))}
        {xLabels.map((s) => (
          <text
            key={s}
            x={x(s)}
            y={H - 6}
            textAnchor="middle"
            className="fill-muted-foreground font-mono"
            fontSize={9}
          >
            {s}
          </text>
        ))}

        {/* the user's own incline is drawn last so it stays on top */}
        {[...styled.filter((c) => !c.isMine), ...styled.filter((c) => c.isMine)].map(
          (c) => (
            <polyline
              key={c.incline}
              points={c.points.map((p) => `${x(p.speed)},${y(p.value)}`).join(" ")}
              fill="none"
              stroke={c.color}
              strokeWidth={c.isMine ? 3 : 1.75}
              strokeDasharray={c.dash}
              strokeOpacity={c.isMine ? 1 : 0.85}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ),
        )}

        <line
          x1={x(input.speedKmh)}
          x2={x(input.speedKmh)}
          y1={PAD.top}
          y2={H - PAD.bottom}
          stroke="var(--chart)"
          strokeWidth={1}
          strokeDasharray="3 3"
        />
        <circle
          cx={x(input.speedKmh)}
          cy={y(myValue)}
          r={5}
          fill="var(--card)"
          stroke="var(--chart)"
          strokeWidth={2.5}
        />
      </svg>

      <p className="mt-1 text-center font-mono text-[11px] text-muted-foreground">
        velocidade (km/h) ·{" "}
        {metric === "kcal"
          ? `kcal em ${formatNumber(input.minutes)} min`
          : "bpm médio estimado"}
      </p>
      <p className="mt-1 text-center text-[11px] text-muted-foreground text-pretty">
        A partir de 8 km/h o cálculo passa de caminhada para corrida, por isso
        a curva muda de ritmo ali.
      </p>

      <ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs font-medium">
        {styled.map((c) => (
          <li key={c.incline} className="flex items-center gap-1.5">
            <svg width="20" height="6" aria-hidden="true" className="shrink-0">
              <line
                x1="1"
                x2="19"
                y1="3"
                y2="3"
                stroke={c.color}
                strokeWidth={c.isMine ? 3 : 2}
                strokeDasharray={c.dash}
                strokeLinecap="round"
              />
            </svg>
            <span className={cn(c.isMine && "font-bold")}>
              {formatNumber(c.incline)}%{c.isMine && " (você)"}
            </span>
          </li>
        ))}
      </ul>

      <details className="mt-3 text-xs">
        <summary className="cursor-pointer rounded-lg py-1 text-center font-bold text-muted-foreground hover:text-foreground">
          Ver os valores em tabela
        </summary>
        {/* em telas estreitas a tabela rola para o lado: focável, para rolar também pelo teclado */}
        <div role="region" aria-label="Valores do gráfico" tabIndex={0} className="mt-2 overflow-x-auto">
          <table className="w-full border-collapse text-right font-mono tabular-nums">
            <caption className="sr-only">
              {meta.label} ({meta.unit}) por velocidade e inclinação
              {metric === "kcal" ? `, em ${formatNumber(input.minutes)} min` : ""}
            </caption>
            <thead>
              <tr className="text-muted-foreground">
                <th scope="col" className="py-1 pr-2 text-left font-sans font-semibold">
                  Inclinação
                </th>
                {tableSpeeds.map((speed) => (
                  <th key={speed} scope="col" className="px-1 py-1 font-semibold">
                    {formatNumber(speed)} km/h
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {styled.map((c) => (
                <tr key={c.incline} className="border-t border-border">
                  <th scope="row" className={cn("py-1 pr-2 text-left font-sans", c.isMine ? "font-bold" : "font-medium")}>
                    {formatNumber(c.incline)}%{c.isMine && " (você)"}
                  </th>
                  {tableSpeeds.map((speed) => {
                    return (
                      <td key={speed} className="px-1 py-1">
                        {formatNumber(Math.round(valueAt(c.incline, speed)))}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
};

/** Rounds a raw step up to 1, 2, 5 × 10ⁿ so axis labels stay readable. */
function niceStep(raw: number): number {
  if (raw <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow;
}
