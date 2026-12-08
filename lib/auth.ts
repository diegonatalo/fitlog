import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { clearRateLimit } from "@/lib/account-rate-limit";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { existingAccountMessage, resetPasswordMessage, verifyEmailMessage } from "@/lib/email-templates";
import * as schema from "@/lib/db/schema";
import { ACCOUNT_HEADER, NAME_MAX, PASSWORD_MAX, PASSWORD_MIN } from "@/lib/auth-form";
import { guardAccountRoutes, limitUser } from "@/lib/auth-guard";
import { writeLimitKey } from "@/lib/validation";
import { paths } from "@/lib/paths";
import { SITE_URL } from "@/lib/site";

/** Endereço do site, para os links dos e-mails. */
const siteUrl = () => (process.env.BETTER_AUTH_URL || SITE_URL).replace(/\/+$/, "");

/**
 * Conta com e-mail e senha, com o e-mail confirmado antes de entrar (lib/email.ts). `BETTER_AUTH_SECRET` assina os cookies de sessão.
 * O endereço do site vem de `BETTER_AUTH_URL` (desenvolvimento e testes) ou, na
 * Vercel, do mesmo `SITE_URL` usado no SEO, sem variável a mais.
 */
export const auth = betterAuth({
  appName: "FitLog",
  baseURL: process.env.BETTER_AUTH_URL || (process.env.VERCEL ? SITE_URL : undefined),
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
      rateLimit: schema.rateLimit,
    },
    transaction: true,
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: PASSWORD_MIN,
    maxPasswordLength: PASSWORD_MAX,
    // sem confirmar o e-mail, não entra: o cadastro não abre sessão e o login responde
    // EMAIL_NOT_VERIFIED (e manda um link novo)
    requireEmailVerification: true,
    resetPasswordTokenExpiresIn: 60 * 60, // 1 hora
    // trocar a senha tira da conta os outros aparelhos (quem tinha a senha antiga)
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail(user.email, resetPasswordMessage({ name: user.name, url }));
    },
    // quem trocou a senha pelo link do e-mail provou que lê esse e-mail
    onPasswordReset: async ({ user }) => {
      if (user.emailVerified) return;
      const context = await auth.$context;
      await context.internalAdapter.updateUser(user.id, { emailVerified: true });
    },
    // o cadastro com e-mail que já tem conta responde igual a um novo (para não revelar
    // quem tem conta); o aviso vai para o e-mail
    onExistingUserSignUp: async ({ user }) => {
      const url = `${siteUrl()}${paths.forgotPassword}`;
      await sendEmail(user.email, existingAccountMessage({ name: user.name, url }));
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    // tentar entrar sem confirmar (com a senha certa) manda um link novo
    sendOnSignIn: true,
    // o link do e-mail já entra na conta
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60 * 24, // 24 horas
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail(user.email, verifyEmailMessage({ name: user.name, url }));
    },
  },
  // excluir a conta pede a senha, e uma aba antiga não apaga a conta de quem entrou depois
  hooks: { before: guardAccountRoutes({ accountHeader: ACCOUNT_HEADER }) },
  // nome e e-mail com limite de tamanho, no cadastro e na edição (lib/auth-guard.ts)
  databaseHooks: {
    user: {
      create: { before: async (user) => ({ data: limitUser(user, NAME_MAX) }) },
      update: { before: async (user) => ({ data: limitUser(user, NAME_MAX) }) },
    },
  },
  // excluir a conta apaga tudo em cascata (user_id nas tabelas do app); a contagem de
  // gravações (rate_limit) não tem chave estrangeira e sai aqui
  user: { deleteUser: { enabled: true, afterDelete: (user) => clearRateLimit(writeLimitKey(user.id)) } },
  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 dias
    updateAge: 60 * 60 * 24, // renova uma vez por dia de uso
    // cada salvamento confere a sessão: com o cache assinado no cookie, não vai ao
    // banco por isso. Sair ou excluir a conta em outro aparelho vale em até 1 minuto.
    cookieCache: { enabled: true, maxAge: 60 },
  },
  // limite de tentativas por IP (ligado em produção), contado no banco para
  // valer em todas as instâncias. Os testes E2E criam muitas contas seguidas
  // do mesmo IP e o desligam com AUTH_RATE_LIMIT=off.
  rateLimit: {
    // O "off" nunca vale em produção na Vercel: uma variável configurada por engano
    // não pode desligar o limite.
    enabled:
      process.env.NODE_ENV === "production" &&
      (process.env.AUTH_RATE_LIMIT !== "off" || process.env.VERCEL_ENV === "production"),
    storage: "database",
    modelName: "rateLimit",
    // a senha de quem já está logado não pode ser adivinhada pela exclusão da conta
    // e os pedidos que mandam e-mail ficam mais apertados que o padrão (3 por minuto), para
    // ninguém encher a caixa de outra pessoa nem gastar a cota do Resend
    customRules: {
      "/delete-user": { window: 60, max: 5 },
      "/sign-up/email": { window: 10 * 60, max: 5 },
      "/request-password-reset": { window: 10 * 60, max: 3 },
      "/send-verification-email": { window: 10 * 60, max: 3 },
    },
  },
  // precisa ser o último: grava o cookie quando o login roda numa Server Action
  plugins: [nextCookies()],
});
