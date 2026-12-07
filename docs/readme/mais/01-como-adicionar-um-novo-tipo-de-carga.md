### Como adicionar um novo tipo de carga

1. Inclua o valor em `LoadType` e uma entrada em `LOAD_TYPES`, em `types/index.ts` (rótulo, unidade, passo e se tem repetições).
2. O tipo de carga vem do equipamento: inclua um valor em `Equipment` e uma entrada em `EQUIPMENT`, em `types/index.ts`, com o novo tipo em `loadType`, e associe um ícone a esse equipamento em `ICONS`, em `components/equipment-toggle.tsx`.
3. Se a unidade tiver formato especial, trate-a em `loadParts`, em `lib/format.ts`.
4. O validador em `lib/schema.ts` aceita qualquer valor de `LOAD_TYPES`, mas tira o tipo do equipamento: use o equipamento do passo 2 nos exercícios de `lib/exercises.ts`. A regra da carga e das repetições (`checkSet`, em `lib/set-input.ts`) é a mesma na tela e no servidor.
