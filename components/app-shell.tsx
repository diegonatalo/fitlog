"use client";

import { useEffect, useMemo, type ReactNode } from "react";
import { useSelectedLayoutSegments } from "next/navigation";
import { GearSixIcon } from "@phosphor-icons/react";
import { Link, ParamsContext, matchPath, useLocation, useNavigate } from "@/lib/router";
import { Header, headerButtonClass } from "./header";
import { SideNav } from "./side-nav";
import { cn } from "@/lib/cn";
import { BottomNav } from "./bottom-nav";
import { SessionDetail } from "./session-detail";
import { SessionScreen } from "./session-screen";
import { SyncNotice } from "./sync-notice";
import { patterns, paths, tabPatterns } from "@/lib/paths";
import { getExercise } from "@/lib/exercises";
import { useStore } from "@/hooks/use-store";
import { useTheme } from "@/hooks/use-theme";
import { useToday } from "@/hooks/use-today";
import { shortDayLabel } from "@/lib/week";
import { THEME_COLORS, THEME_KEY } from "@/lib/storage";
import { SITE_NAME } from "@/lib/site";
import type { Store } from "@/hooks/use-workout-store";

type HeaderInfo = {
  title: string;
  subtitle?: string;
};

type Params = Record<string, string | undefined>;

/**
 * Header copy per route. Ordered most-specific first so static segments
 * (/treino/novo) are considered before dynamic ones (/treino/:id).
 */
const HEADER_RULES: {
  pattern: string;
  resolve: (params: Params, store: Store, today: string) => HeaderInfo;
}[] = [
  {
    pattern: patterns.home,
    // a data só existe depois da hidratação (useToday)
    resolve: (_p, _s, today) => ({ title: "Hoje", subtitle: today ? shortDayLabel(today) : undefined }),
  },
  {
    pattern: patterns.schedule,
    resolve: () => ({ title: "Agenda", subtitle: "Organize seus treinos" }),
  },
  {
    pattern: patterns.workouts,
    resolve: () => ({ title: "Treinos", subtitle: "Monte e organize" }),
  },
  {
    pattern: patterns.library,
    resolve: () => ({ title: "Biblioteca", subtitle: "Todos os exercícios" }),
  },
  {
    pattern: patterns.history,
    resolve: () => ({ title: "Histórico", subtitle: "Treinos e cardio" }),
  },
  {
    pattern: patterns.cardio,
    resolve: () => ({ title: "Cardio", subtitle: "Calculadora de esteira" }),
  },
  { pattern: patterns.settings, resolve: () => ({ title: "Ajustes" }) },
  {
    pattern: patterns.progress,
    resolve: () => ({ title: "Progresso", subtitle: "Sua evolução" }),
  },
  { pattern: patterns.newWorkout, resolve: () => ({ title: "Novo treino" }) },
  {
    pattern: patterns.editWorkout,
    resolve: () => ({ title: "Editar treino" }),
  },
  {
    pattern: patterns.exercise,
    resolve: (p) => ({
      title: getExercise(p.id ?? "")?.name ?? "Exercício",
    }),
  },
  {
    pattern: patterns.workout,
    resolve: (p, store) => ({
      title: store.workouts.find((w) => w.id === p.id)?.name ?? "Treino",
    }),
  },
  {
    pattern: patterns.session,
    resolve: (p, store) => ({
      title:
        store.sessions.find((s) => s.id === p.id)?.name ??
        "Treino em andamento",
      subtitle: "Sessão ativa",
    }),
  },
  {
    pattern: patterns.sessionDetail,
    resolve: (p, store) => ({
      title: store.sessions.find((s) => s.id === p.id)?.name ?? "Sessão",
    }),
  },
];

/** Telas com layout de duas colunas em telas largas; as outras ficam numa coluna centralizada. */
const WIDE_PATTERNS = [patterns.home, patterns.schedule, patterns.workouts, patterns.progress, patterns.session];

/**
 * Sem sinal, a tela que abre pode não ser a do endereço: o service worker entrega a do
 * início no lugar de uma que não está guardada (public/sw.js). O treino em andamento e o
 * resumo dele, que têm endereço próprio, são desenhados aqui a partir dos dados
 * (`offlinePatterns` em lib/paths.ts). Nas outras telas, `children`.
 */
const ScreenAt = ({ pathname, children }: { pathname: string; children: ReactNode }) => {
  const opened = `${paths.home}/${useSelectedLayoutSegments().join("/")}`;
  const session = matchPath(patterns.session, pathname);
  const detail = matchPath(patterns.sessionDetail, pathname);
  const match = session ?? detail;
  if (!match || opened === pathname) return children;
  return (
    <ParamsContext value={match.params}>{session ? <SessionScreen /> : <SessionDetail />}</ParamsContext>
  );
};

export const AppShell = ({ children }: { children: ReactNode }) => {
  const { theme, toggle: onToggleTheme } = useTheme(THEME_KEY, THEME_COLORS);
  const store = useStore();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const today = useToday();

  const isTab = useMemo(
    () => tabPatterns.some((p) => matchPath(p, pathname)),
    [pathname],
  );
  // telas com layout próprio para telas largas
  const wide = useMemo(
    () => WIDE_PATTERNS.some((p) => matchPath(p, pathname)),
    [pathname],
  );
  const progress = !!matchPath(patterns.progress, pathname);

  const header = useMemo<HeaderInfo>(() => {
    for (const rule of HEADER_RULES) {
      const match = matchPath(rule.pattern, pathname);
      if (match) return rule.resolve(match.params, store, today);
    }
    return { title: "FitLog" };
  }, [pathname, store, today]);

  // o <title> de cada tela vem do metadata da rota; nas telas com id, ele ganha o nome
  // (do treino, do exercício, da sessão), que só existe no navegador
  useEffect(() => {
    const name = header.subtitle === "Sessão ativa" ? `${header.title} · Sessão ativa` : header.title;
    const title = `${name} | ${SITE_NAME}`;
    const apply = () => {
      if (document.title !== title) document.title = title;
    };
    apply();
    // o Next aplica o metadata da rota depois da navegação: o nome volta por cima dele
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [header]);

  // fechar a aba no meio de um salvamento perderia a última mudança
  useEffect(() => {
    if (!store.saving) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [store.saving]);

  return (
    <div className="flex min-h-dvh flex-col md:pl-62" data-saving={store.saving || undefined}>
      <SideNav theme={theme} onToggleTheme={onToggleTheme} />
      <Header
        width={wide ? "wide" : "narrow"}
        tabOnDesktop={progress}
        theme={theme}
        onToggleTheme={onToggleTheme}
        showBack={!isTab}
        onBack={() => navigate(-1)}
        title={header.title}
        subtitle={header.subtitle}
        rightSlot={
          isTab && (
            <Link
              to={paths.settings}
              aria-label="Ajustes"
              className={cn(headerButtonClass, "md:hidden")}
            >
              <GearSixIcon size={20} weight="bold" />
            </Link>
          )
        }
      />

      <main
        id="conteudo"
        className={cn(
          "mx-auto w-full max-w-2xl flex-1 px-4 pb-32 pt-4 md:pb-14",
          wide && "md:max-w-[1160px] md:px-10 md:pt-6",
        )}
      >
        <SyncNotice />
        <ScreenAt pathname={pathname}>{children}</ScreenAt>
      </main>

      {isTab && (
        <div className="md:hidden">
          <BottomNav />
        </div>
      )}
    </div>
  );
};
