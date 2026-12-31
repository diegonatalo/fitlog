import Link from "next/link";
import { BrandLink } from "@/components/landing/brand-link";
import { LandingThemeToggle } from "@/components/landing/landing-theme-toggle";
import { LegalPage } from "@/components/legal-page";
import { SiteFooter } from "@/components/site-footer";
import { CARDIO_LIMITS } from "@/lib/cardio";
import { PRIVACY_EMAIL, SOURCE_URL } from "@/lib/site";

/** Data da última mudança nos textos (`AAAA-MM-DD`). */
const PRIVACY_UPDATED_AT = "2026-12-31";
const TERMS_UPDATED_AT = "2026-12-28";

const linkClass = "font-semibold text-accent-text underline underline-offset-2";

const Header = () => (
  <div className="flex items-center justify-between gap-3">
    <BrandLink />
    <LandingThemeToggle />
  </div>
);

const Shell = ({ children }: { children: React.ReactNode }) => (
  // [data-legal]: o visual do FitLog para o LegalPage do modelo (app/globals.css)
  <div data-legal className="flex min-h-full flex-col bg-background text-foreground">
    {children}
    <SiteFooter privacy terms sourceUrl={SOURCE_URL} authorUrl="https://diegonatalo.dev" />
  </div>
);

const Contact = () => (
  <a href={`mailto:${PRIVACY_EMAIL}`} className={linkClass}>
    {PRIVACY_EMAIL}
  </a>
);

/** Um dado da política: para quê, a base legal (LGPD, art. 7º ou 11) e por quanto tempo fica. */
const Item = ({ data, purpose, basis, keep }: { data: React.ReactNode; purpose: string; basis: string; keep: string }) => (
  <li>
    <strong>{data}</strong>: {purpose} <em>Base legal:</em> {basis}. <em>Por quanto tempo:</em> {keep}.
  </li>
);

const listClass = "list-disc space-y-2 pl-5";

export const PrivacyPage = () => (
  <Shell>
    <LegalPage
      header={<Header />}
      title="Privacidade"
      summary="O FitLog guarda seus treinos na sua conta, num banco de dados, para você acessar de qualquer aparelho. Esta página diz o que é guardado, para quê, por quanto tempo, quem consegue ler e como apagar."
      updatedAt={PRIVACY_UPDATED_AT}
      sections={[
        {
          id: "responsavel",
          title: "Quem é o responsável",
          content: (
            <p>
              O FitLog é mantido por <strong>Diego Natalo</strong>, como projeto pessoal. Ele decide o que é guardado e
              para quê (o controlador, na LGPD) e responde pelos pedidos sobre os seus dados: <Contact />.
            </p>
          ),
        },
        {
          id: "o-que-fica-guardado",
          title: "O que fica guardado",
          content: (
            <>
              <ul className={listClass}>
                <Item
                  data="Nome e e-mail, e a senha guardada só como hash"
                  purpose="entrar na conta e receber os e-mails dela (não dá para ler a senha a partir do hash)."
                  basis="execução de contrato"
                  keep="até você excluir a conta"
                />
                <Item
                  data="Cadastro que nunca confirmou o e-mail"
                  purpose="deixar você confirmar depois."
                  basis="execução de contrato"
                  keep="7 dias depois do cadastro, e então sai na limpeza automática, explicada abaixo"
                />
                <Item
                  data="Endereço IP e navegador de cada sessão"
                  purpose="manter você conectado."
                  basis="legítimo interesse (segurança)"
                  keep="até você sair ou até 30 dias sem uso; a sessão vencida sai na limpeza automática"
                />
                <Item
                  data="Contagem de tentativas de login, cadastro e envio de e-mail, com o IP e, nos envios, um código derivado do e-mail (hash)"
                  purpose="limitar tentativas e evitar abusos. O código só serve para contar os envios a um mesmo endereço: o e-mail em si não fica nessa contagem."
                  basis="legítimo interesse (segurança)"
                  keep="1 dia depois da última tentativa, e então sai na limpeza automática"
                />
                <Item
                  data="Contagem de gravações da conta"
                  purpose="limitar o volume de gravações. Guarda só o número de gravações do último minuto."
                  basis="legítimo interesse (segurança)"
                  keep="até você excluir a conta"
                />
                <Item
                  data="Links de confirmar o e-mail e de trocar a senha"
                  purpose="confirmar que o e-mail é seu."
                  basis="execução de contrato"
                  keep="vencem em 24 horas (confirmação) ou 1 hora (senha) e saem na limpeza automática depois disso"
                />
                <Item
                  data="Seus treinos, a agenda da semana, as séries (carga e repetições), o histórico das sessões e o tempo de descanso"
                  purpose="o app funcionar e mostrar sua evolução."
                  basis="execução de contrato"
                  keep="até você apagar ou excluir a conta"
                />
                <Item
                  data="Observações que você escrever nas sessões e nas séries"
                  purpose="lembrar como foi o treino. São texto livre: use para o treino (ritmo, cargas, o que ajustar) e evite escrever dados de saúde que não queira guardar."
                  basis="execução de contrato"
                  keep="até você apagar ou excluir a conta"
                />
                <Item
                  data="Identificador e data do que você apagou, sem o conteúdo"
                  purpose="uma mudança antiga que ainda estava a caminho (de uma aba ou de um aparelho sem sinal) não trazer o registro de volta."
                  basis="execução de contrato"
                  keep="cerca de 2 meses, e então sai na próxima vez que alguém abrir o app"
                />
              </ul>
              <p>
                <strong>Limpeza automática:</strong> roda quando alguém entra na conta, seja quem for, no máximo uma vez
                por hora. O que passou do prazo é apagado nela: em geral, no primeiro login de qualquer pessoa depois do
                prazo, e não no minuto em que ele termina.
              </p>
              <p>
                Esses dados ficam num banco de dados Postgres, ligados à sua conta, e só são usados para o app funcionar.
                Nunca vão para propaganda nem para estatísticas. Não pedimos CPF nem outros dados sensíveis além dos de
                saúde descritos abaixo, que são opcionais.
              </p>
            </>
          ),
        },
        {
          id: "dados-de-saude",
          title: "Dados de saúde",
          content: (
            <>
              <ul className={listClass}>
                <Item
                  data="Peso, idade e sexo do perfil do cardio e, em cada cardio salvo, o peso usado no cálculo e as calorias e a frequência cardíaca estimadas"
                  purpose="estimar calorias e frequência cardíaca e mostrar seu histórico de cardio."
                  basis="consentimento específico e destacado (LGPD, art. 11, I), dado na caixa dos Ajustes antes de preencher; guardamos a data em que você marcou"
                  keep="até você retirar o consentimento, apagar todos os dados ou excluir a conta"
                />
              </ul>
              <p>
                O FitLog é só para maiores de {CARDIO_LIMITS.age.min} anos, e o perfil não aceita uma idade menor.
                Preencher é opcional: os treinos funcionam sem esses dados. Sem a caixa marcada, o perfil e o cardio não
                são gravados. Para <strong>retirar o consentimento</strong>, desmarque a caixa em Ajustes: o perfil e
                todos os cardios salvos são apagados na hora, e também a cópia das telas guardada neste navegador (veja
                &quot;Cookies e o que fica no navegador&quot;). Sem internet, a cópia sai na hora e o banco é apagado quando
                a conexão volta com o app aberto, e só com o que existia na hora do pedido: um cardio registrado depois,
                em outro aparelho, fica, e o consentimento continua valendo para ele até você o retirar de novo. Esses
                dados nunca vão para URL, log ou estatística, e não
                são compartilhados com ninguém além dos operadores listados em &quot;Quem mais recebe dados&quot;.
              </p>
            </>
          ),
        },
        {
          id: "no-navegador",
          title: "Cookies e o que fica no navegador",
          content: (
            <>
              <p>
                Usamos só os cookies necessários para manter você conectado. Não usamos estatísticas de visita,
                propaganda nem cookies de rastreamento.
              </p>
              <ul className={listClass}>
                <li>
                  <code>better-auth.session_token</code>: identifica a sessão. Dura até você sair ou até 30 dias sem
                  uso. Os scripts da página não leem esse cookie, e ele só vai para este site.
                </li>
                <li>
                  <code>better-auth.session_data</code>: uma cópia assinada da sessão (com seu nome e e-mail), para o
                  app não consultar o banco a cada salvamento. Dura 1 minuto.
                </li>
              </ul>
              <p>
                No armazenamento do navegador ficam a escolha de tema claro ou escuro e, só enquanto não chegam ao
                banco (por exemplo, sem sinal na academia), as mudanças que você fez e ainda não foram salvas,
                separadas por aba, com um identificador aleatório de cada aba guardado só nela. Elas são enviadas de
                novo quando a conexão volta, quando outra aba do FitLog continua aberta depois de você fechar a que
                tinha as mudanças, ou na próxima vez que você abrir o app, e saem do navegador assim que são salvas,
                quando você sai da conta (o app tenta enviá-las antes e, se não conseguir, pergunta se você quer sair
                assim mesmo) ou quando outra conta entra neste navegador. Só na aba aberta, e até ela ser
                fechada, ficam também o treino que você está montando e ainda não salvou (apagado ao salvar, ao sair da
                tela ou ao sair da conta) e a hora em que você pulou o descanso, para não se perderem se a página
                recarregar. Para abrir sem internet, o
                navegador guarda também as páginas públicas do site e uma cópia das telas do app e dos dados da conta,
                nunca os links dos e-mails:
              </p>
              <ul className={listClass}>
                <Item
                  data="Cópia da tela inicial e das telas em que o app foi aberto ou recarregado, e uma cópia dos dados da conta, atualizada a cada mudança salva neste navegador: nome, e-mail, treinos, séries, histórico, observações e, se você preencheu, os dados de saúde (o perfil e os cardios salvos)"
                  purpose="o app abrir sem internet, já com o que você salvou por último neste navegador (o treino em andamento, por exemplo). Com internet, as telas vêm do servidor; se ele demorar mais de alguns segundos, a cópia abre no lugar e os dados são lidos de novo assim que der. A cópia fica só neste navegador, sem criptografia própria: quem usa o mesmo aparelho pode conseguir ler."
                  basis="execução de contrato e, para os dados de saúde, o seu consentimento específico (LGPD, art. 11, I)"
                  keep="até você, neste navegador, sair ou excluir a conta, apagar todos os dados ou retirar o consentimento dos dados de saúde, ou até outra conta entrar nele. Se a sessão acabar de outro jeito (venceu, ou você saiu por outro aparelho), a cópia sai na próxima vez que o app for aberto aqui com internet; até lá, só limpando os dados do site no navegador"
                />
              </ul>
              <p>
                Depois de apagada, a cópia volta a ser guardada, já com os dados atuais, quando você abre o app com
                internet. Apagar só um registro (um treino ou um cardio, por exemplo) o tira da cópia dos dados, mas não
                das cópias das telas; apagar dados por outro aparelho não muda na hora nenhuma cópia daqui. A dos dados é
                trocada quando o app é aberto ou recarregado com internet, ou quando você volta a ele e os dados são
                lidos de novo, e a de cada tela, quando ela é aberta ou recarregada. Para apagar todas as cópias, saia da conta.
              </p>
            </>
          ),
        },
        {
          id: "quem-consegue-ler",
          title: "Quem consegue ler",
          content: (
            <>
              <p>No app, cada conta vê só os próprios dados.</p>
              <p>
                Fora do app, <strong>quem mantém o FitLog</strong> (Diego Natalo) administra o banco e a hospedagem e
                tecnicamente consegue ler o que você registra, inclusive os dados de saúde. Os dados{" "}
                <strong>não têm criptografia de ponta a ponta</strong>.
              </p>
            </>
          ),
        },
        {
          id: "terceiros",
          title: "Quem mais recebe dados",
          content: (
            <ul className={listClass}>
              <li>
                A <strong>Vercel</strong> (Vercel Inc., Estados Unidos), a hospedagem do site, que registra dados técnicos de acesso
                (como IP, navegador e a página pedida, inclusive os links dos e-mails) para entregar as páginas e evitar
                abusos. O servidor que lê e grava fica em <strong>São Paulo</strong>, mas a empresa e parte dos registros
                ficam nos <strong>Estados Unidos</strong> (transferência internacional, LGPD, art. 33).
              </li>
              <li>
                O <strong>Neon</strong> (Neon Inc., Estados Unidos), onde fica o banco de dados com a conta e os dados do app, inclusive os de
                saúde. O banco fica na região de <strong>São Paulo</strong>, mas a empresa fica nos{" "}
                <strong>Estados Unidos</strong> e pode tratar dados fora do Brasil, por exemplo em suporte e manutenção
                (transferência internacional, LGPD, art. 33). O Neon guarda um histórico de recuperação do banco por
                até 6 horas.
              </li>
              <li>
                O <strong>Resend</strong>, que entrega os e-mails da conta: o link para confirmar o e-mail e o link
                para trocar a senha. Ele recebe só o seu <strong>e-mail</strong> e o conteúdo dessas mensagens,
                e trata esses dados nos <strong>Estados Unidos</strong> (transferência internacional, LGPD, art. 33).
                O FitLog não manda propaganda nem newsletter.
              </li>
            </ul>
          ),
        },
        {
          id: "seus-direitos",
          title: "Seus direitos",
          content: (
            <>
              <p>
                Pela LGPD (art. 18), você pode pedir para confirmar que tratamos seus dados, ver, corrigir, levar ou
                apagar esses dados, saber com quem são compartilhados e revogar um consentimento. Pelo próprio app, em
                Ajustes:
              </p>
              <ul className={listClass}>
                <li>
                  <strong>Baixar meus dados</strong>: um arquivo JSON com a conta e tudo o que está nela, lido do servidor na hora
                  (precisa de internet).
                </li>
                <li>
                  <strong>Mudar nome</strong> corrige o nome; treinos, séries e o perfil do cardio você corrige nas
                  próprias telas.
                </li>
                <li>
                  Desmarcar a caixa do <strong>perfil do cardio</strong> retira o consentimento e apaga os dados de
                  saúde.
                </li>
                <li>
                  <strong>Apagar todos os dados</strong> e <strong>Excluir conta</strong>, descritos em &quot;Como
                  apagar&quot;.
                </li>
              </ul>
              <p>
                Para o que o app não faz sozinho, como trocar o e-mail da conta, escreva para <Contact /> com o e-mail
                da conta. Respondemos em até 15 dias.
              </p>
            </>
          ),
        },
        {
          id: "como-apagar",
          title: "Como apagar",
          content: (
            <p>
              Em Ajustes, &quot;Apagar todos os dados&quot; apaga treinos, séries, histórico, cardio e o perfil do
              cardio e mantém a conta. &quot;Excluir conta&quot; apaga na hora a conta, as sessões, os links de e-mail e
              tudo o que está nela. Nos dois casos você não consegue recuperar. Pedido sem internet, &quot;Apagar todos os
              dados&quot; espera a conexão voltar com o app aberto e apaga só o que existia na hora do pedido. &quot;Apagar todos os dados&quot; mantém
              só os identificadores do que foi apagado, sem o conteúdo (por cerca de 2 meses), e &quot;Excluir
              conta&quot; apaga também esses identificadores e a contagem de gravações da conta. Cópias podem continuar
              por até 6 horas no histórico de recuperação do Neon. A contagem de tentativas por IP e a de envios por e-mail
              não são apagadas com a conta, mas saem na limpeza automática, 1 dia depois da última tentativa. Sair ou excluir a conta também apaga deste navegador as mudanças que
              ainda não tinham sido salvas e a cópia das telas do app; &quot;Apagar todos os dados&quot; também apaga
              essa cópia.
            </p>
          ),
        },
        {
          id: "mudancas",
          title: "Mudanças",
          content: <p>Quando esta página mudar, a data no topo muda junto.</p>,
        },
        {
          id: "contato",
          title: "Contato",
          content: (
            <p>
              Dúvidas sobre esta página: <Contact />.
            </p>
          ),
        },
      ]}
    />
  </Shell>
);

export const TermsPage = () => (
  <Shell>
    <LegalPage
      header={<Header />}
      title="Termos de uso"
      summary="As regras para usar o FitLog. Ao usar o app, você concorda com elas."
      updatedAt={TERMS_UPDATED_AT}
      sections={[
        {
          id: "o-que-e",
          title: "O que é o FitLog",
          content: (
            <p>
              Um diário de treino gratuito, mantido por Diego Natalo como projeto pessoal. O código é aberto, no{" "}
              <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer" className={linkClass}>
                GitHub
              </a>
              .
            </p>
          ),
        },
        {
          id: "quem-pode-usar",
          title: "Quem pode usar",
          content: (
            <p>O FitLog é só para maiores de {CARDIO_LIMITS.age.min} anos.</p>
          ),
        },
        {
          id: "nao-e-orientacao",
          title: "Não é orientação médica nem de treino",
          content: (
            <p>
              O FitLog só registra o que você faz. As estimativas de calorias e de frequência cardíaca do cardio são
              aproximadas e não servem para diagnóstico. Antes de começar ou mudar um treino, procure um médico e um
              profissional de educação física.
            </p>
          ),
        },
        {
          id: "seus-dados",
          title: "Seus dados",
          content: (
            <p>
              Para usar o app você cria uma conta com e-mail e senha; guarde a senha com você e não a compartilhe. Seus
              dados ficam na sua conta, e você pode apagá-los ou excluir a conta a qualquer momento em Ajustes. O FitLog
              é um projeto pessoal, sem garantia de que os dados nunca se percam. Detalhes em{" "}
              <Link href="/privacidade" className={linkClass}>
                Privacidade
              </Link>
              .
            </p>
          ),
        },
        {
          id: "disponibilidade",
          title: "Disponibilidade",
          content: (
            <p>
              O FitLog é oferecido &quot;como está&quot;, sem garantia de que vai funcionar sempre ou sem erros. Ele pode
              mudar ou sair do ar.
            </p>
          ),
        },
        {
          id: "contato",
          title: "Contato",
          content: (
            <p>
              <Contact />
            </p>
          ),
        },
      ]}
    />
  </Shell>
);
