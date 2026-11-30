import { SET_LIMITS, maxLoadFor } from "@/lib/set-input";
import type { LoadTypeMeta } from "@/types";

type SetLimitNoticeProps = { meta: LoadTypeMeta };

/** Explica por que o botão não salva quando a carga ou as repetições passam do teto. */
export const SetLimitNotice = ({ meta }: SetLimitNoticeProps) => (
  <p role="alert" className="mt-2 text-sm font-medium text-destructive">
    {meta.hasReps
      ? `Use no máximo ${maxLoadFor(meta)} ${meta.unit} e ${SET_LIMITS.reps} repetições.`
      : `Use no máximo ${maxLoadFor(meta)} ${meta.unit}.`}
  </p>
);
