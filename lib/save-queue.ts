/** Esperas entre as novas tentativas de um salvamento que falhou (a última se repete). */
export const RETRY_DELAYS_MS = [1_000, 2_000, 5_000, 10_000, 30_000] as const;

export type SaveQueueState = {
  /** Mudanças que ainda não chegaram ao banco (a que está indo e as da fila). */
  pending: number;
  /** A primeira da fila falhou e está esperando a próxima tentativa. */
  failed: boolean;
  /** Algum salvamento voltou com conflito (outro aparelho mudou a mesma coisa). */
  conflict: boolean;
  /** Algum registro novo foi recusado porque a conta chegou ao limite (RECORD_LIMITS). */
  full: boolean;
};

type Timer = ReturnType<typeof setTimeout>;

type Options<T> = {
  wait?: (ms: number, run: () => void) => Timer;
  cancel?: (timer: Timer) => void;
  onError?: (error: unknown) => void;
  /** Chamada a cada mudança na fila, com o que ainda falta salvar (para guardar no navegador). */
  onQueueChange?: (items: T[]) => void;
};

/**
 * Fila dos salvamentos em segundo plano. As mudanças vão ao banco uma de cada vez e na
 * ordem em que aconteceram (salvar e depois apagar a mesma série nunca chegam invertidos).
 * Se uma falha (rede caiu na academia, por exemplo), ela fica na frente da fila e é tentada
 * de novo sozinha, com esperas crescentes; as seguintes esperam por ela. Nada é descartado:
 * enquanto houver algo na fila, `pending` fica acima de zero e a tela segura o fechamento.
 * As Server Actions gravam pelo id, então repetir um salvamento é seguro.
 * Uma recusa do servidor ("conflict" ou "full") não é falha de rede: repetir daria a
 * mesma resposta, então a mudança sai da fila e só fica o aviso.
 */
export const createSaveQueue = <T = undefined>(
  onChange: (state: SaveQueueState) => void,
  {
    wait = (ms, run) => setTimeout(run, ms),
    cancel = (timer) => clearTimeout(timer),
    onError = (error) => console.error(error),
    onQueueChange,
  }: Options<T> = {},
) => {
  const queue: { save: () => Promise<unknown>; item: T }[] = [];
  let running = false;
  let failures = 0;
  let failed = false;
  let conflict = false;
  let full = false;
  let timer: Timer | undefined;

  const emit = () => onChange({ pending: queue.length, failed, conflict, full });
  const changed = () => onQueueChange?.(queue.map((entry) => entry.item));

  const drain = async () => {
    if (running) return;
    running = true;
    while (queue.length > 0) {
      try {
        const result = await queue[0].save();
        if (result === "conflict") conflict = true;
        if (result === "full") full = true;
        queue.shift();
        changed();
        failures = 0;
        failed = false;
        emit();
      } catch (error) {
        onError(error);
        failures += 1;
        failed = true;
        emit();
        running = false;
        const delay = RETRY_DELAYS_MS[Math.min(failures, RETRY_DELAYS_MS.length) - 1];
        timer = wait(delay, () => {
          timer = undefined;
          void drain();
        });
        return;
      }
    }
    running = false;
  };

  return {
    /** Põe a mudança na fila. Durante a espera de uma nova tentativa, ela aguarda a vez. */
    enqueue(save: () => Promise<unknown>, item?: T) {
      queue.push({ save, item: item as T });
      changed();
      emit();
      if (!timer) void drain();
    },
    /** Tenta de novo já (botão "Tentar de novo" ou a conexão voltou). */
    retryNow() {
      if (timer) {
        cancel(timer);
        timer = undefined;
      }
      void drain();
    },
  };
};

export type SaveQueue<T = undefined> = ReturnType<typeof createSaveQueue<T>>;
