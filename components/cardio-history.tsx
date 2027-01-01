import { useState } from "react";
import { PersonSimpleRunIcon, TrashIcon } from "@phosphor-icons/react";
import { Link } from "@/lib/router";
import { ConfirmDialog } from "./confirm-dialog";
import { EmptyState } from "./empty-state";
import { paths } from "@/lib/paths";
import { formatNumber, formatTime, relativeDay } from "@/lib/format";
import { useFocusAfterRemove } from "@/hooks/use-focus-after-remove";
import { useStore } from "@/hooks/use-store";
import type { CardioSession } from "@/types";

/** "Hoje, 14:30": diz qual é a sessão, como ela aparece na lista. */
const when = (s: CardioSession) => `${relativeDay(s.createdAt)}, ${formatTime(s.createdAt)}`;

export const CardioHistory = () => {
  const { cardioSessions, removeCardioSession } = useStore();
  const [toDelete, setToDelete] = useState<CardioSession | null>(null);
  const { rootRef, willRemove } = useFocusAfterRemove<HTMLElement>(cardioSessions);

  if (cardioSessions.length === 0) {
    return (
      <section ref={rootRef}>
        <EmptyState
          icon={PersonSimpleRunIcon}
          title="Nenhum cardio salvo"
          description="Calcule uma sessão na aba Cardio e toque em Salvar sessão para montar seu histórico."
          action={
            <Link
              to={paths.cardio}
              className="inline-flex h-12 items-center gap-2 rounded-2xl bg-primary px-5 font-extrabold text-primary-foreground"
            >
              Abrir calculadora
            </Link>
          }
        />
      </section>
    );
  }

  const totalKcal = cardioSessions.reduce((n, s) => n + s.kcal, 0);
  const totalMin = cardioSessions.reduce((n, s) => n + s.minutes, 0);

  return (
    <section ref={rootRef}>
      <p className="mb-3 font-mono text-xs text-muted-foreground">
        {cardioSessions.length}{" "}
        {cardioSessions.length === 1 ? "sessão" : "sessões"} · {formatNumber(totalMin)} min ·{" "}
        {formatNumber(totalKcal)} kcal
      </p>
      <ul className="flex flex-col gap-2">
        {cardioSessions.map((s) => (
          <li
            key={s.id}
            className="flex items-center gap-3 rounded-[20px] border border-border bg-card p-3.5"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold">
                {relativeDay(s.createdAt)}{" "}
                <span className="font-normal text-muted-foreground">
                  · {formatTime(s.createdAt)}
                </span>
              </span>
              <span className="block font-mono text-xs text-muted-foreground">
                {formatNumber(s.minutes)} min · {formatNumber(s.speedKmh)} km/h · {formatNumber(s.inclinePct)}%
              </span>
            </span>
            <span className="text-right font-mono text-xs">
              <span className="block font-bold">{formatNumber(s.kcal)} kcal</span>
              <span className="block text-muted-foreground">
                ~{s.avgHr} bpm
              </span>
            </span>
            <button
              onClick={() => setToDelete(s)}
              aria-label={`Excluir sessão: ${when(s)}`}
              className="grid size-10 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-destructive"
            >
              <TrashIcon size={18} />
            </button>
          </li>
        ))}
      </ul>

      {toDelete && (
        <ConfirmDialog
          title="Excluir sessão?"
          description={`${when(toDelete)} · ${formatNumber(toDelete.minutes)} min a ${formatNumber(toDelete.speedKmh)} km/h. Ela será removida do histórico de cardio, e isso não pode ser desfeito.`}
          confirmLabel="Excluir"
          cancelLabel="Cancelar"
          onConfirm={() => {
            willRemove(cardioSessions.findIndex((s) => s.id === toDelete.id));
            removeCardioSession(toDelete.id);
            setToDelete(null);
          }}
          onCancel={() => setToDelete(null)}
        />
      )}
    </section>
  );
};
