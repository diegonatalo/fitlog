"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { DownloadSimpleIcon, TrashIcon } from "@phosphor-icons/react";
import { EXERCISES } from "@/lib/exercises";
import { readAccountData } from "@/lib/account-data";
import { buildExport, exportFileName } from "@/lib/export";
import { useAccount, useStore } from "@/hooks/use-store";
import type { Store } from "@/hooks/use-workout-store";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { CardioProfileForm } from "@/components/cardio-profile-form";
import { AccountSection } from "@/components/account-section";
import { ThemeChoice } from "@/components/theme-choice";

/** O arquivo de "Baixar meus dados": sendo lido, sem o que não foi salvo, ou por que não saiu. */
type ExportState = "reading" | "partial" | "offline" | "signed-out" | null;

/** Sem conexão ou fora da conta, o pedido espera na fila: só está apagado quando o servidor responde. */
const clearText = ({ clearStatus, syncFailure }: Pick<Store, "clearStatus" | "syncFailure">) => {
  if (clearStatus === "done") return "Dados apagados.";
  if (syncFailure === "network") return "Tudo será apagado da sua conta quando a conexão voltar.";
  if (syncFailure === "signed-out") return "Tudo será apagado da sua conta quando você entrar de novo.";
  return "Apagando…";
};

export const SettingsPage = () => {
  const store = useStore();
  const account = useAccount();
  const [exporting, setExporting] = useState<ExportState>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  // um JSON com tudo o que a conta guarda no servidor, e não o que esta tela carregou ao abrir
  const downloadData = async () => {
    if (exporting === "reading") return;
    setExporting("reading");
    const left = await store.savePending();
    const result = await readAccountData(account.id);
    if (result === null || result === "signed-out") return setExporting(result ?? "offline");
    const data = buildExport(result.account, result.data);
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = exportFileName();
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExporting(left > 0 ? "partial" : null);
  };

  return (
    <div className="flex flex-col gap-6">
      <Section
        title="Conta"
        description="Seus dados ficam salvos nesta conta e aparecem em qualquer aparelho em que você entrar."
      >
        <AccountSection />
      </Section>

      <Section title="Aparência" description="Siga o tema do aparelho ou escolha um fixo.">
        <ThemeChoice />
      </Section>

      <Section
        title="Perfil"
        description="Usado nas estimativas de calorias e frequência cardíaca da aba Cardio."
      >
        <CardioProfileForm />
      </Section>

      <Section
        title="Seus dados"
        description="Uma cópia de tudo o que está na sua conta, num arquivo JSON."
      >
        <button
          type="button"
          onClick={downloadData}
          aria-disabled={exporting === "reading" || undefined}
          className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-input font-bold hover:bg-muted aria-disabled:opacity-60"
        >
          <DownloadSimpleIcon size={18} weight="bold" /> Baixar meus dados
        </button>
        <p role="status" className="text-sm text-muted-foreground empty:-mt-3">
          {exporting === "reading"
            ? "Preparando o arquivo…"
            : exporting === "partial"
              ? "O arquivo não tem as últimas mudanças deste aparelho, que ainda não foram salvas na sua conta."
              : null}
        </p>
        {(exporting === "offline" || exporting === "signed-out") && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {exporting === "offline"
              ? "Não foi possível baixar seus dados. Verifique sua conexão e tente de novo."
              : "Esta aba não está mais na sua conta. Entre de novo para baixar seus dados."}
          </p>
        )}
      </Section>

      <Section
        title="Zona de perigo"
        description="Apaga treinos, sessões e registros da sua conta. A conta continua existindo."
      >
        <button
          onClick={() => setConfirmClear(true)}
          className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-destructive/40 font-bold text-destructive hover:bg-destructive/10"
        >
          <TrashIcon size={18} weight="bold" /> Apagar todos os dados
        </button>
        <p role="status" className="text-sm font-medium text-accent-text empty:-mt-3">
          {store.clearStatus && clearText(store)}
        </p>
      </Section>

      <nav aria-label="Documentos" className="flex justify-center gap-5 text-sm">
        <Link href="/privacidade" className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          Privacidade
        </Link>
        <Link href="/termos" className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          Termos de uso
        </Link>
      </nav>

      <p className="text-center text-xs text-muted-foreground">
        FitLog · {EXERCISES.length} exercícios · {store.sets.length}{" "}
        séries · {store.finishedSessions.length} sessões
      </p>

      {confirmClear && (
        <ConfirmDialog
          title="Apagar todos os dados?"
          description="Treinos, séries, sessões, agenda e cardio são apagados para sempre. Essa ação não pode ser desfeita."
          confirmLabel="Apagar tudo"
          cancelLabel="Cancelar"
          onConfirm={() => {
            store.clearAll();
            setConfirmClear(false);
          }}
          onCancel={() => setConfirmClear(false)}
        />
      )}
    </div>
  );
};

const Section = ({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) => {
  return (
    <section className="flex flex-col gap-3 rounded-[26px] border border-border bg-card p-[18px]">
      <div>
        <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
          {title}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground text-pretty">
          {description}
        </p>
      </div>
      {children}
    </section>
  );
};
