import { useEffect, useRef, useState } from "react";
import { CheckIcon } from "@phosphor-icons/react";
import type { Equipment, Exercise, WorkoutSet } from "@/types";
import { equipmentMeta, loadTypeMeta, muscleLabel } from "@/types";
import { setsForEquipment } from "@/lib/exercises";
import { useEquipmentChoice } from "@/hooks/use-equipment-choice";
import { formatSet, loadParts } from "@/lib/format";
import { recordIds } from "@/lib/stats";
import { cn } from "@/lib/cn";
import { EditSetDialog } from "./edit-set-dialog";
import { EquipmentToggle } from "./equipment-toggle";
import { LogForm } from "./log-form";

type SessionExerciseCardProps = {
  exercise: Exercise;
  /** posição do exercício no treino, a partir de 1 */
  position: number;
  total: number;
  /** sets logged in the current session, oldest first */
  sets: WorkoutSet[];
  /** every set of this exercise, from any session, newest first */
  history: WorkoutSet[];
  /** as séries da sessão anterior deste exercício, em ordem */
  previous: WorkoutSet[];
  onAddSet: (equipment: Equipment, load: number, reps: number) => boolean;
  onUpdateSet: (id: string, patch: { load: number; reps: number; note: string }) => void;
  onRemoveSet: (id: string) => void;
  /** leva o foco ao nome do exercício ao montar (quando a pessoa abre outro exercício) */
  focusTitle?: boolean;
};

const HEAD = "pb-2 font-mono text-[10px] font-normal tracking-[0.08em] text-muted-foreground";

/** O exercício da vez: as séries numa tabela com a sessão anterior ao lado, e o registro da próxima. */
export const SessionExerciseCard = ({
  exercise,
  position,
  total,
  sets,
  history,
  previous,
  onAddSet,
  onUpdateSet,
  onRemoveSet,
  focusTitle = false,
}: SessionExerciseCardProps) => {
  const [editing, setEditing] = useState<WorkoutSet | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  // a série removida: o foco vai para a anterior (ou para o campo de carga), e não para o <body>
  const focusAfterRemove = useRef<number | null>(null);

  useEffect(() => {
    if (focusTitle) titleRef.current?.focus();
    // só ao montar: o cartão é recriado (key) a cada exercício aberto
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const removed = focusAfterRemove.current;
    if (removed === null) return;
    focusAfterRemove.current = null;
    const buttons = tableRef.current?.querySelectorAll<HTMLElement>("button");
    const target = buttons?.[Math.min(removed, buttons.length) - 1];
    (target ?? tableRef.current?.closest("section")?.querySelector<HTMLElement>("input"))?.focus();
  }, [sets]);
  const records = recordIds(history);
  // the latest set of this session, or else the last one ever logged
  const last = sets[sets.length - 1] ?? history[0];
  const [equipment, setEquipment] = useEquipmentChoice(exercise, last);
  const lastForEquipment =
    setsForEquipment([...sets].reverse(), exercise, equipment)[0] ??
    setsForEquipment(history, exercise, equipment)[0];
  const rows = Math.max(sets.length + 1, previous.length);
  // as colunas seguem o que foi registrado ou, sem série ainda, o equipamento escolhido
  const metas = (sets.length > 0 ? sets.map((s) => s.loadType) : [equipmentMeta(equipment).loadType]).map(loadTypeMeta);
  const mixed = metas.some((m) => m.unit !== metas[0].unit);
  // série de tempo não tem repetições
  const showReps = metas.some((m) => m.hasReps);

  return (
    <section aria-label={exercise.name} className="overflow-hidden rounded-[28px] border border-border bg-card">
      <div className="flex flex-col gap-1.5 px-[18px] pt-[18px] pb-3">
        <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
          Exercício {position} de {total} · {muscleLabel(exercise.muscleGroup)}
        </p>
        <h2
          ref={titleRef}
          tabIndex={-1}
          className="text-[26px] leading-tight font-extrabold font-stretch-semi-expanded focus:outline-none"
        >
          {exercise.name}
        </h2>
      </div>

      {exercise.equipments.length > 1 && (
        <div className="px-[18px]">
          <EquipmentToggle options={exercise.equipments} value={equipment} onChange={setEquipment} />
        </div>
      )}

      <div className="px-[18px] pt-3.5">
        {/* tabela de verdade: o leitor de tela lê cada valor com a coluna (anterior, kg, reps) */}
        <table ref={tableRef} className="w-full table-fixed border-collapse">
          <caption className="sr-only">Séries de {exercise.name}, com a sessão anterior ao lado</caption>
          <colgroup>
            <col className="w-10" />
            <col />
            <col className="w-[4.5rem]" />
            {showReps && <col className="w-[3.75rem]" />}
            <col className="w-11" />
          </colgroup>
          <thead>
            <tr className="text-left">
              <th scope="col" className={HEAD}>
                <abbr title="Série" className="no-underline">SÉR.</abbr>
              </th>
              <th scope="col" className={HEAD}>
                ANTERIOR
              </th>
              <th scope="col" className={cn(HEAD, "pr-2 text-right")}>
                {mixed ? "CARGA" : metas[0].unit.toUpperCase()}
              </th>
              {showReps && (
                <th scope="col" className={cn(HEAD, "pr-2 text-right")}>
                  REPS
                </th>
              )}
              <th scope="col" className={HEAD}>
                <span className="sr-only">Situação</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }, (_, i) => {
              const set = sets[i];
              const before = previous[i];
              const record = set && records.has(set.id);
              const empty = <span aria-hidden="true">—</span>;
              return (
                <tr
                  key={set?.id ?? `vazia-${i}`}
                  className={cn("relative border-t border-border", set && "hover:bg-muted/40")}
                >
                  <th scope="row" className="h-12 text-left font-normal">
                    {set ? (
                      // o botão cobre a linha inteira (o clique em qualquer coluna edita a série)
                      <button
                        onClick={() => setEditing(set)}
                        aria-label={`Editar série ${i + 1}`}
                        className="font-mono text-sm font-bold text-muted-foreground after:absolute after:inset-0 after:content-['']"
                      >
                        {i + 1}
                      </button>
                    ) : (
                      <span
                        className={cn(
                          "font-mono text-sm font-bold",
                          i === sets.length ? "text-accent-text" : "text-muted-foreground",
                        )}
                      >
                        {i + 1}
                      </span>
                    )}
                  </th>
                  <td className="font-mono text-[13px] text-muted-foreground">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate">{before ? formatSet(before) : empty}</span>
                      {!before && <span className="sr-only">sem série anterior</span>}
                      {record && (
                        <span className="shrink-0 rounded-md bg-record/15 px-1.5 py-0.5 font-sans text-[10px] font-extrabold text-record">
                          RECORDE
                        </span>
                      )}
                    </span>
                    {set?.note && <span className="mt-0.5 block truncate font-sans text-xs italic">{set.note}</span>}
                  </td>
                  <td
                    className={cn(
                      "pr-2 text-right font-mono text-base font-bold",
                      !set && "text-muted-foreground",
                      record && "text-record",
                    )}
                  >
                    {set ? loadParts(set.loadType, set.load).value : empty}
                    {set && mixed && (
                      <span className="block text-[10px] leading-tight font-normal text-muted-foreground">
                        {loadTypeMeta(set.loadType).unit}
                      </span>
                    )}
                  </td>
                  {showReps && (
                    <td className={cn("pr-2 text-right font-mono text-base font-bold", !set && "text-muted-foreground")}>
                      {set && loadTypeMeta(set.loadType).hasReps ? set.reps : empty}
                    </td>
                  )}
                  <td>
                    {set ? (
                      <span className="grid size-7 place-items-center ml-auto rounded-[9px] bg-accent/15 text-accent-text">
                        <CheckIcon size={16} weight="bold" aria-hidden="true" />
                        <span className="sr-only">feita</span>
                      </span>
                    ) : (
                      <span className="ml-auto block size-7 rounded-[9px] border-[1.5px] border-dashed border-input">
                        <span className="sr-only">ainda não feita</span>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-1.5 border-t border-border bg-background/50 p-[18px]">
        <LogForm
          bare
          hideEquipment
          equipments={exercise.equipments}
          equipment={equipment}
          onEquipmentChange={setEquipment}
          suggestion={lastForEquipment && { load: lastForEquipment.load, reps: lastForEquipment.reps }}
          onSave={(load, reps) => onAddSet(equipment, load, reps)}
        />
      </div>

      {editing && (
        <EditSetDialog
          set={editing}
          onClose={() => setEditing(null)}
          onSave={(patch) => {
            onUpdateSet(editing.id, patch);
            setEditing(null);
          }}
          onRemove={() => {
            focusAfterRemove.current = sets.findIndex((s) => s.id === editing.id);
            onRemoveSet(editing.id);
            setEditing(null);
          }}
        />
      )}
    </section>
  );
};
