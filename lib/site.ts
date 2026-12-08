/**
 * URL pública do site, sem barra final. Usada nas tags Open Graph, no canonical,
 * no robots.txt e no sitemap.xml. Para publicar em outro domínio, defina
 * NEXT_PUBLIC_SITE_URL no build.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ??
  "https://dn-fitlog.vercel.app"
).replace(/\/+$/, "");

/**
 * Páginas públicas, listadas no sitemap. O app (`/app`) pede login e as telas de
 * entrar e criar conta não são indexadas.
 */
export const ROUTES = ["/", "/privacidade", "/termos"];

/**
 * Contato para pedidos sobre dados pessoais (LGPD, art. 18), mostrado em `/privacidade`.
 * Caixa única dos projetos; o `+fitlog` separa os pedidos deste app.
 */
export const PRIVACY_EMAIL = "contato.diegonatalo+fitlog@gmail.com";

/**
 * Remetente dos e-mails da conta (confirmar o e-mail, trocar a senha). O domínio
 * `mail.diegonatalo.dev` é o mesmo em todos os projetos, verificado no Resend.
 */
export const EMAIL_FROM = "FitLog <nao-responda@mail.diegonatalo.dev>";

/** Repositório público, no rodapé. */
export const SOURCE_URL = "https://github.com/diegonatalo/fitlog";

export const SITE_NAME = "FitLog";
export const SITE_DESCRIPTION =
  "FitLog é o diário de treino que cabe no bolso: registre séries, monte treinos, bata recordes, estime calorias e frequência cardíaca na esteira e acompanhe sua evolução. Grátis, com seus dados salvos na sua conta.";
