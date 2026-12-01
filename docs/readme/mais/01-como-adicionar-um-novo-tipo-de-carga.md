### 🧩 Como adicionar um novo tipo de carga

1. Inclua o valor em `LoadType` e uma entrada em `LOAD_TYPES`, em `types/index.ts` (rótulo, unidade, passo e se tem repetições).
2. Associe um ícone em `ICONS`, em `components/load-type-toggle.tsx`.
3. Se a unidade tiver formato especial, trate-a em `loadParts`, em `lib/format.ts`.
4. O validador em `lib/schema.ts` aceita qualquer valor de `LOAD_TYPES`, mas tira o tipo do equipamento: ligue o novo tipo a um equipamento em `EQUIPMENT` e use esse equipamento nos exercícios de `lib/exercises.ts`. A regra da carga e das repetições (`checkSet`, em `lib/set-input.ts`) é a mesma na tela e no servidor.
