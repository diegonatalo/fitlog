import type { AccountData } from "@/lib/account-data";
import type { AppData } from "@/lib/schema";

const iso = (ts: number | null | undefined) => (ts == null ? null : new Date(ts).toISOString());

/**
 * "Baixar meus dados" (LGPD, art. 18, II e V): tudo o que a conta guarda, num JSON
 * legível, com as datas em ISO. `data` é o que o servidor tem agora
 * (/api/data), e não o que a tela carregou ao abrir.
 */
export function buildExport(account: AccountData["account"], data: AppData, now = Date.now()) {
  return {
    app: "FitLog",
    exportedAt: iso(now),
    account: { name: account.name, email: account.email },
    healthConsentAt: iso(data.healthConsentAt),
    cardioProfile: data.cardioProfile,
    restSeconds: data.restSeconds,
    schedule: data.schedule,
    workouts: data.workouts.map((w) => ({ ...w, createdAt: iso(w.createdAt) })),
    sessions: data.sessions.map((s) => ({
      ...s,
      startedAt: iso(s.startedAt),
      finishedAt: iso(s.finishedAt),
      ...(s.reopenedAt !== undefined && { reopenedAt: iso(s.reopenedAt) }),
    })),
    sets: data.sets.map((s) => ({ ...s, createdAt: iso(s.createdAt) })),
    cardioSessions: data.cardioSessions.map((c) => ({ ...c, createdAt: iso(c.createdAt) })),
  };
}

/** Nome do arquivo, com a data local: `fitlog-meus-dados-2026-12-10.json`. */
export function exportFileName(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `fitlog-meus-dados-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}
