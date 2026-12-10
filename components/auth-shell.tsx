import Link from "next/link";
import type { ReactNode, Ref } from "react";
import { BrandLink } from "@/components/landing/brand-link";
import { LandingThemeToggle } from "@/components/landing/landing-theme-toggle";
import { SiteFooter } from "@/components/site-footer";
import { SOURCE_URL } from "@/lib/site";

/** Botão principal das telas da conta (o mesmo do formulário de entrar). */
export const primaryButtonClass =
  "mt-2 h-14 rounded-[18px] bg-primary font-extrabold text-primary-foreground transition-opacity font-stretch-semi-expanded hover:opacity-90 disabled:opacity-60 aria-disabled:opacity-60";

/** Link de texto das telas da conta. */
export const textLinkClass = "font-bold text-foreground underline decoration-accent decoration-2 underline-offset-4";

/**
 * Moldura das telas da conta fora do formulário de entrar: recuperar a senha,
 * escolher uma senha nova e confirmar o e-mail.
 */
export const AuthShell = ({ title, lead, children }: { title: string; lead?: ReactNode; children: ReactNode }) => (
  <div className="flex min-h-full flex-col bg-background text-foreground">
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pt-4 pb-8 sm:pt-8">
      <div className="flex items-center justify-between gap-3">
        <BrandLink />
        <LandingThemeToggle />
      </div>
      <main id="conteudo" className="pt-8">
        <AuthHeading title={title} lead={lead} />
        {children}
      </main>
    </div>
    <SiteFooter privacy terms sourceUrl={SOURCE_URL} authorUrl="https://diegonatalo.dev" />
  </div>
);

type AuthHeadingProps = {
  title: string;
  lead?: ReactNode;
  /** Para levar o foco ao título quando a tela troca sem navegação (ex.: "Confira seu e-mail"). */
  headingRef?: Ref<HTMLHeadingElement>;
};

export const AuthHeading = ({ title, lead, headingRef }: AuthHeadingProps) => (
  <>
    <h1
      ref={headingRef}
      tabIndex={headingRef ? -1 : undefined}
      className="text-4xl leading-none font-extrabold tracking-tight font-stretch-expanded focus:outline-none"
    >
      {title}
    </h1>
    {lead && <p className="mt-3 mb-6 text-[15px] text-muted-foreground text-pretty">{lead}</p>}
  </>
);

const noticeClass = "rounded-[14px] border border-border bg-muted px-4 py-3 text-sm font-medium";

/** Aviso de que deu certo (ou do que fazer agora), lido pelo leitor de tela. */
export const AuthNotice = ({ children }: { children: ReactNode }) => (
  <p role="status" className={noticeClass}>
    {children}
  </p>
);

/**
 * Região `role="status"` que já existe antes do aviso: o leitor de tela só lê o que muda
 * dentro de uma região que já estava na página. Vazia, não ocupa espaço.
 */
export const AuthStatus = ({
  children,
  noticeRef,
  className = "",
}: {
  children?: ReactNode;
  /** Para levar o foco ao aviso quando o botão que estava focado sai da tela. */
  noticeRef?: Ref<HTMLParagraphElement>;
  /** Classes do aviso (ex.: a margem), para a região vazia não ocupar espaço. */
  className?: string;
}) => (
  <div role="status">
    {children ? (
      <p ref={noticeRef} tabIndex={noticeRef ? -1 : undefined} className={`${noticeClass} focus:outline-none ${className}`}>
        {children}
      </p>
    ) : null}
  </div>
);

/** Erro de envio, no mesmo estilo do formulário de entrar. */
export const AuthError = ({ children, errorRef }: { children: ReactNode; errorRef?: Ref<HTMLParagraphElement> }) => (
  <p
    ref={errorRef}
    tabIndex={errorRef ? -1 : undefined}
    role="alert"
    className="rounded-[14px] border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive focus:outline-none"
  >
    {children}
  </p>
);

export const BackToSignIn = ({ label = "Voltar para entrar" }: { label?: string }) => (
  <p className="mt-6 text-center text-sm text-muted-foreground">
    <Link href="/entrar" className={textLinkClass}>
      {label}
    </Link>
  </p>
);
