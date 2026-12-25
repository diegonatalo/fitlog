"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "@/lib/router";
import {
  CheckIcon,
  FireIcon,
  FloppyDiskIcon,
  GearSixIcon,
  HeartbeatIcon,
  LightbulbIcon,
  PersonSimpleRunIcon,
} from "@phosphor-icons/react";
import { CardioChart } from "@/components/cardio-chart";
import { Stepper } from "@/components/stepper";
import { CARDIO_LIMITS, ZONES, estimate, inRange, tips } from "@/lib/cardio";
import type { CardioInput } from "@/lib/cardio";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { paths } from "@/lib/paths";
import { useStore } from "@/hooks/use-store";

function parseInput(speed: string, incline: string, minutes: string) {
  const input: CardioInput = {
    speedKmh: Number.parseFloat(speed),
    inclinePct: Number.parseFloat(incline),
    minutes: Number.parseFloat(minutes),
  };
  const valid =
    inRange(input.speedKmh, CARDIO_LIMITS.speedKmh) &&
    inRange(input.inclinePct, CARDIO_LIMITS.inclinePct) &&
    inRange(input.minutes, CARDIO_LIMITS.minutes);
  return valid ? input : null;
}

export const CardioPage = () => {
  const store = useStore();
  const { cardioSessions } = store;
  // o perfil só vale com a autorização para os dados de saúde (sem ela, o cardio não é salvo)
  const profile = store.healthConsentAt !== null ? store.cardioProfile : null;
  const last = cardioSessions[0];

  const [speed, setSpeed] = useState(String(last?.speedKmh ?? 6));
  const [incline, setIncline] = useState(String(last?.inclinePct ?? 5));
  const [minutes, setMinutes] = useState(String(last?.minutes ?? 30));
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!saved) return;
    const id = window.setTimeout(() => setSaved(false), 1400);
    return () => window.clearTimeout(id);
  }, [saved]);

  // mudar os valores já é outra sessão: o botão volta a salvar na hora
  const change = (set: (value: string) => void) => (value: string) => {
    set(value);
    setSaved(false);
  };

  const input = parseInput(speed, incline, minutes);
  const result = profile && input ? estimate(input, profile) : null;

  const save = () => {
    // um segundo toque enquanto o botão diz "Salvo" gravaria a mesma sessão de novo
    if (saved || !profile || !input || !result) return;
    store.addCardioSession({
      speedKmh: input.speedKmh,
      inclinePct: input.inclinePct,
      minutes: input.minutes,
      weightKg: profile.weightKg,
      kcal: result.kcal,
      avgHr: result.avgHr,
    });
    setSaved(true);
  };

  return (
    <div className="flex flex-col gap-4">
      {profile ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card py-2.5 pr-2.5 pl-4">
          <p className="font-mono text-sm text-muted-foreground">
            {formatNumber(profile.weightKg)} kg · {profile.age} anos ·{" "}
            {profile.sex === "male" ? "masc." : "fem."}
          </p>
          <Link
            to={paths.settings}
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-muted px-3 text-sm font-bold"
          >
            <GearSixIcon size={16} weight="bold" /> Editar perfil
          </Link>
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-input px-4 py-6 text-center">
          <p className="text-sm text-muted-foreground text-pretty">
            Para estimar calorias e frequência cardíaca, autorize e preencha
            seu perfil (peso, idade e sexo) nos Ajustes.
          </p>
          <Link
            to={paths.settings}
            className="mt-4 inline-flex h-12 items-center gap-2 rounded-2xl bg-primary px-5 font-extrabold text-primary-foreground"
          >
            Preencher perfil
          </Link>
        </div>
      )}

      <Card title="Sessão na esteira" icon={<PersonSimpleRunIcon size={18} />}>
        <div className="grid grid-cols-2 gap-3">
          <Stepper label="Velocidade (km/h)" value={speed} onChange={change(setSpeed)} step={0.1} min={CARDIO_LIMITS.speedKmh.min} />
          <Stepper label="Inclinação (%)" value={incline} onChange={change(setIncline)} step={1} />
          <div className="col-span-2">
            <Stepper label="Tempo (min)" value={minutes} onChange={change(setMinutes)} step={5} min={CARDIO_LIMITS.minutes.min} />
          </div>
        </div>
      </Card>

      {result && profile && input && (
        <>
          <section className="rounded-[26px] border border-border bg-card p-[18px]">
            <div className="grid grid-cols-2 gap-3">
              <Stat
                icon={<FireIcon size={16} weight="fill" />}
                label="Calorias"
                value={result.kcal}
                unit="kcal"
              />
              <Stat
                icon={<HeartbeatIcon size={16} weight="fill" />}
                label="Freq. cardíaca"
                value={result.avgHr}
                unit="bpm"
              />
            </div>

            <div className="mt-4">
              <div className="flex items-baseline justify-between text-xs">
                <span className="font-bold">
                  Zona {result.zone.id} · {result.zone.label}
                </span>
                <span className="font-mono text-muted-foreground">
                  {Math.round((result.avgHr / result.maxHr) * 100)}% da FC máx. ({result.maxHr})
                </span>
              </div>
              <div className="mt-1.5 flex gap-1" aria-hidden>
                {ZONES.map((z) => (
                  <span
                    key={z.id}
                    className={cn(
                      "h-2.5 flex-1 rounded-full",
                      z.id === result.zone.id ? "bg-accent" : "bg-muted",
                    )}
                  />
                ))}
              </div>
            </div>

            <button
              onClick={save}
              aria-disabled={saved || undefined}
              className={cn(
                "mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl font-extrabold transition-all font-stretch-semi-expanded",
                saved
                  ? "bg-foreground text-background"
                  : "bg-primary text-primary-foreground",
              )}
            >
              {saved ? (
                <>
                  <CheckIcon size={20} weight="bold" /> Salvo no histórico!
                </>
              ) : (
                <>
                  <FloppyDiskIcon size={20} weight="bold" /> Salvar sessão
                </>
              )}
            </button>
            {/* sempre montada: o "Salvo no histórico!" do botão dura só 1,4 s */}
            <p role="status" className="sr-only">
              {saved ? "Sessão de cardio salva no histórico." : ""}
            </p>
            <p className="mt-2 text-center text-[11px] text-muted-foreground">
              Estimativa com margem de erro de 10–20%. Não substitui orientação
              profissional.
            </p>
          </section>

          <CardioChart input={input} profile={profile} />

          <Card title="Dicas" icon={<LightbulbIcon size={18} />}>
            <ul className="flex flex-col gap-3">
              {tips(input, profile, result).map((t) => (
                <li key={t.title}>
                  <p className="text-sm font-bold">{t.title}</p>
                  <p className="text-sm text-muted-foreground text-pretty">
                    {t.text}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
};

const Card = ({
  title,
  icon,
  children,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) => {
  return (
    <section className="rounded-[26px] border border-border bg-card p-[18px]">
      <h2 className="mb-3 flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
        {icon} {title}
      </h2>
      {children}
    </section>
  );
};

const Stat = ({
  icon,
  label,
  value,
  unit,
}: {
  icon: ReactNode;
  label: string;
  value: number;
  unit: string;
}) => {
  return (
    <div className="flex flex-col gap-1.5 py-1">
      <p className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
        {icon} {label}
      </p>
      <p className="font-mono text-4xl font-bold leading-none">
        {formatNumber(value)}
        <span className="ml-1 text-sm font-medium text-muted-foreground">
          {unit}
        </span>
      </p>
    </div>
  );
};
