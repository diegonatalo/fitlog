"use client";

import { useState, type ReactNode } from "react";
import { useWorkoutStore, type Persistence } from "@/hooks/use-workout-store";
import { AccountContext, StoreContext, type Account } from "@/hooks/use-store";
import type { AppData } from "@/lib/schema";
import * as actions from "@/lib/data/actions";
import { useAppData } from "@/hooks/use-app-data";
import { useDataRefresh } from "@/hooks/use-data-refresh";
import { usePendingStorage } from "@/hooks/use-pending-storage";
import type { PendingOp } from "@/lib/pending-saves";

/** As ações presas ao dono dos dados: com outra conta logada, o servidor recusa. */
const persistenceFor = (owner: string): Persistence => ({
  saveSet: (set, before) => actions.saveSet(owner, set, before),
  deleteSet: (id) => actions.deleteSet(owner, id),
  saveWorkout: (workout, before) => actions.saveWorkout(owner, workout, before),
  deleteWorkout: (id) => actions.deleteWorkout(owner, id),
  saveSession: (session, before, setIds) => actions.saveSession(owner, session, before, setIds),
  deleteSession: (id, seen) => actions.deleteSession(owner, id, seen),
  saveCardioSession: (session) => actions.saveCardioSession(owner, session),
  deleteCardioSession: (id) => actions.deleteCardioSession(owner, id),
  saveSchedule: (schedule, before) => actions.saveSchedule(owner, schedule, before),
  saveCardioProfile: (profile, before) => actions.saveCardioProfile(owner, profile, before),
  saveRestSeconds: (seconds) => actions.saveRestSeconds(owner, seconds),
  giveHealthConsent: (requestedAt) => actions.giveHealthConsent(owner, { requestedAt, sentAt: Date.now() }),
  revokeHealthConsent: (requestedAt) =>
    actions.revokeHealthConsent(owner, requestedAt === undefined ? undefined : { requestedAt, sentAt: Date.now() }),
  clearAllData: (requestedAt, schedule) =>
    actions.clearAllData(
      owner,
      requestedAt === undefined ? undefined : { requestedAt, sentAt: Date.now(), schedule },
    ),
});

type Props = {
  initialData: AppData;
  account: Account;
  children: ReactNode;
};

/**
 * Os dados chegam do servidor já carregados, ou da cópia deste aparelho quando o app abre
 * sem sinal. As telas são desenhadas só no navegador porque várias dependem da data e da
 * hora de quem está usando: no servidor (e na hidratação) sai vazio, e o HTML sempre coincide.
 */
export const StoreProvider = ({ initialData, account: initialAccount, children }: Props) => {
  // congelada junto com o store, que também só lê os dados iniciais uma vez
  const [account] = useState(initialAccount);
  const { opening, onSaved } = useAppData(account.id, initialData);
  if (!opening) return null;
  return (
    <LoadedStore {...opening} account={account} onSaved={onSaved}>
      {children}
    </LoadedStore>
  );
};

type LoadedStoreProps = {
  data: AppData;
  fromCopy: boolean;
  account: Account;
  onSaved: (op: PendingOp) => Promise<void>;
  children: ReactNode;
};

const LoadedStore = ({ data, fromCopy, account, onSaved, children }: LoadedStoreProps) => {
  const [persistence] = useState(() => persistenceFor(account.id));
  const pendingStorage = usePendingStorage(account.id);
  const store = useWorkoutStore(data, persistence, pendingStorage, onSaved);
  useDataRefresh(account.id, store, fromCopy);
  // um treino que só existe na fila ainda não está nos dados: a tela dele voltaria ao início
  if (!store.restored) return null;
  return (
    <AccountContext value={account}>
      <StoreContext value={store}>{children}</StoreContext>
    </AccountContext>
  );
};
