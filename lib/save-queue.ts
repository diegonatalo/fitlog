/** Esperas entre as novas tentativas de um salvamento que falhou (a última se repete). */
export const RETRY_DELAYS_MS = [1_000, 2_000, 5_000, 10_000, 30_000] as const;

/**
 * Falhas seguidas da mesma mudança (cerca de um minuto, com as esperas acima) a partir
 * das quais a tela oferece descartá-la: uma exceção que não é de rede (um erro do
 * servidor, por exemplo) seguraria a fila para sempre.
 */
export const STUCK_AFTER = 5;

/**
 * Por que a primeira da fila está esperando:
 * - `network`: a chamada falhou (sem sinal, servidor fora do ar, versão nova publicada);
 * - `limited`: o servidor pediu para esperar (salvamentos demais em pouco tempo);
 * - `signed-out`: este navegador não está mais na conta da tela (a sessão expirou ou
 *   outra conta entrou). Tentar de novo funciona assim que a pessoa entrar de novo.
 */
export type SaveFailure = "network" | "limited" | "signed-out";

export type SaveQueueState = {
  /** Mudanças que ainda não chegaram ao banco (a que está indo e as da fila). */
  pending: number;
  /** A primeira da fila não foi salva e está esperando a próxima tentativa (e o motivo). */
  failure: SaveFailure | null;
  /** A primeira da fila falhou por exceção STUCK_AFTER vezes seguidas: pode ser descartada. */
  stuck: boolean;
  /** Algum salvamento voltou com conflito (outro aparelho mudou a mesma coisa). */
  conflict: boolean;
  /** Algum registro novo chegou tarde demais (STALE_CREATE_MS) e foi recusado. */
  expired: boolean;
  /** Algum registro novo foi recusado porque a conta chegou ao limite (RECORD_LIMITS). */
  full: boolean;
  /** O servidor recusou os dados de alguma mudança. */
  invalid: boolean;
};

type Timer = ReturnType<typeof setTimeout>;

type Options<T> = {
  wait?: (ms: number, run: () => void) => Timer;
  cancel?: (timer: Timer) => void;
  onError?: (error: unknown) => void;
  /** Chamada a cada mudança na fila, com o que ainda falta salvar (para guardar no navegador). */
  onQueueChange?: (items: T[]) => void;
  /** Chamada com a resposta final de cada mudança que sai da fila (salva ou recusada). */
  onResult?: (item: T, result: unknown) => void;
  /** Chamada com o que está na fila quando ela para à espera de tentar de novo, e a cada mudança que entra nessa espera. */
  onWaiting?: (items: T[]) => void;
};

/** Respostas finais: repetir a mudança daria a mesma resposta. */
const REFUSALS = ["conflict", "expired", "full", "invalid"] as const;
type Refusal = (typeof REFUSALS)[number];

/** Respostas que passam com o tempo: a mudança espera e é enviada de novo. */
const WAITS: readonly unknown[] = ["limited", "signed-out"] satisfies SaveFailure[];

const isRefusal = (result: unknown): result is Refusal => (REFUSALS as readonly unknown[]).includes(result);

/**
 * Fila dos salvamentos em segundo plano. As mudanças vão ao banco uma de cada vez e na
 * ordem em que aconteceram (salvar e depois apagar a mesma série nunca chegam invertidos).
 * Se uma falha (rede caiu na academia, por exemplo), ela fica na frente da fila e é tentada
 * de novo sozinha, com esperas crescentes; as seguintes esperam por ela. Nada é descartado
 * sem a pessoa pedir: enquanto houver algo na fila, `pending` fica acima de zero e a tela
 * segura o fechamento. As Server Actions gravam pelo id, então repetir um salvamento é seguro.
 * Uma recusa do servidor ("conflict", "expired", "full" ou "invalid") não é falha de rede: repetir daria a
 * mesma resposta, então a mudança sai da fila e só fica o aviso.
 */
export const createSaveQueue = <T = undefined>(
  onChange: (state: SaveQueueState) => void,
  {
    wait = (ms, run) => setTimeout(run, ms),
    cancel = (timer) => clearTimeout(timer),
    onError = (error) => console.error(error),
    onQueueChange,
    onResult,
    onWaiting,
  }: Options<T> = {},
) => {
  const queue: { save: () => Promise<unknown>; item: T }[] = [];
  let running = false;
  let failures = 0;
  let failure: SaveFailure | null = null;
  const refused: Record<Refusal, boolean> = { conflict: false, expired: false, full: false, invalid: false };
  let timer: Timer | undefined;
  /** Quem espera a fila esvaziar (`flush`). */
  let waiters: ((empty: boolean) => void)[] = [];

  const settle = (empty: boolean) => {
    const settled = waiters;
    waiters = [];
    for (const resolve of settled) resolve(empty);
  };

  const emit = () =>
    onChange({
      pending: queue.length,
      failure,
      stuck: failure === "network" && failures >= STUCK_AFTER,
      ...refused,
    });
  const items = () => queue.map((entry) => entry.item);
  const changed = () => onQueueChange?.(items());

  /** Tira a primeira da fila e zera a contagem de falhas. */
  const shift = () => {
    queue.shift();
    changed();
    failures = 0;
    failure = null;
  };

  const retryLater = (reason: SaveFailure) => {
    failures += 1;
    failure = reason;
    emit();
    running = false;
    const delay = RETRY_DELAYS_MS[Math.min(failures, RETRY_DELAYS_MS.length) - 1];
    timer = wait(delay, () => {
      timer = undefined;
      void drain();
    });
    onWaiting?.(items());
    settle(false);
  };

  const drain = async () => {
    if (running) return;
    running = true;
    while (queue.length > 0) {
      const head = queue[0];
      let result: unknown;
      try {
        result = await head.save();
      } catch (error) {
        onError(error);
        if (queue[0] !== head) continue;
        retryLater("network");
        return;
      }
      // a fila foi esvaziada enquanto esta ia (`clear`): a resposta não interessa mais
      if (queue[0] !== head) continue;
      if (WAITS.includes(result)) {
        retryLater(result as SaveFailure);
        return;
      }
      if (isRefusal(result)) refused[result] = true;
      shift();
      onResult?.(head.item, result);
      emit();
    }
    running = false;
    settle(true);
  };

  /** Tenta de novo já (botão "Tentar de novo" ou a conexão voltou). */
  const retryNow = () => {
    if (timer) {
      cancel(timer);
      timer = undefined;
    }
    void drain();
  };

  return {
    /** Põe a mudança na fila. Durante a espera de uma nova tentativa, ela aguarda a vez. */
    enqueue(save: () => Promise<unknown>, item?: T) {
      queue.push({ save, item: item as T });
      changed();
      emit();
      if (timer) onWaiting?.(items());
      else void drain();
    },
    retryNow,
    /** O que ainda falta salvar, com a que está indo na frente. */
    items,
    /** Tenta enviar tudo já: `true` quando a fila esvazia, `false` na primeira que não vai. */
    flush() {
      if (queue.length === 0) return Promise.resolve(true);
      const done = new Promise<boolean>((resolve) => waiters.push(resolve));
      retryNow();
      return done;
    },
    /** Esvazia a fila sem enviar (a pessoa saiu da conta). */
    clear() {
      if (timer) cancel(timer);
      timer = undefined;
      queue.length = 0;
      failures = 0;
      failure = null;
      changed();
      emit();
    },
    /**
     * Descarta a primeira da fila, que não sai do lugar (só quando `stuck`), e segue com as
     * outras. Conta como recusa (`invalid`): a tela só volta ao que está salvo ao recarregar.
     */
    discardStuck() {
      if (running || failure !== "network" || failures < STUCK_AFTER) return;
      shift();
      refused.invalid = true;
      emit();
      retryNow();
    },
  };
};

export type SaveQueue<T = undefined> = ReturnType<typeof createSaveQueue<T>>;
