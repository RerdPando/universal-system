# Fase 4 - Recorrência de show com ocorrências independentes (W3a, servidor)

## O que o plano diz (levantamento por grep em docs/plano-modulo-shows-eventos)
- PLANO-COMPLETO.md:52 e docs/01-visao-escopo-regras.md:43: "Recorrências planejadas como ocorrências independentes" (escopo da visão, lado dos aperfeiçoamentos).
- PLANO-COMPLETO.md:1241 e docs/11-roadmap-tarefas.md:68: Fase 4 (opcional), primeiro item: "Recorrência de show com ocorrências independentes."
- PLANO-COMPLETO.md:62 (BR-01): uma ocorrência = show numa filial, dia e janela, mesmo cruzando meia-noite; guarda UTC + TZ local e data comercial. Linha 565 e T08 (linha 1084, docs/10:27): show 20:00-02:00 é a mesma ocorrência, sem erro na virada.
- PLANO-COMPLETO.md:397: `show_evento` = "uma ocorrência por show".
- PLANO-COMPLETO.md:634 (docs/06:30): `POST /shows/:id/duplicar` (criar nova ocorrência/rascunho, shows.gerenciar). Docs/14:45 registra que `duplicar` e recorrência NÃO foram implementados.
- PLANO-COMPLETO.md:1302 (docs/12:25): áreas diferentes coexistem; conflito = mesma área e janela; evento conjunto = uma ocorrência com vários artistas.

## O que o plano NÃO diz (omisso; suposições adotadas, o mínimo seguro)
Padrão de repetição, limite de ocorrências, exceções, edição "esta vs esta e as futuras", cancelamento de série, ACL, API. Nenhum critério de aceite específico existe além de "ocorrências independentes". Critérios usados (derivados de BR-01, T08 e das regras do módulo):
1. Cada ocorrência é um `show_evento` comum (ciclo de vida, revision/If-Match, conflito de agenda, áreas, artistas) e pode ser editada/cancelada sozinha por `PUT /shows/:id` e `POST /shows/:id/cancelar`, sem afetar as demais.
2. Virada de dia: janela = data local + hora de início + duração; `data_comercial` = dia de início.
3. Conflito de agenda mesmo critério do módulo (mesma filial, área e janela sobreposta, só shows AGENDADO/EM_EXECUCAO/SUSPENSO ocupam agenda).
4. Nada cria cobrança ou couvert (a série copia só título, observações, cachê previsto, áreas e artistas; sem regra de couvert).

## Suposições registradas
- Frequências: SEMANAL (7 dias), QUINZENAL (14 dias), MENSAL (mesma posição do dia da semana no mês: 2º sábado; se a data inicial cair na 5ª ocorrência, vale "última"). Dia da semana = o da data inicial.
- Término: `data_final` e/ou `quantidade` (ao menos um; vale o que vier primeiro). Teto: 52 ocorrências por série (acima disso, 400, nunca trunca em silêncio). Data inicial não pode estar no passado.
- Exceções: lista de datas (dia comercial) puladas.
- Fuso: America/Sao_Paulo, deslocamento fixo -03:00 (sem horário de verão desde 2019, como o resto do módulo).
- Duração 1 min a 48 h (igual ao show avulso). Como o intervalo mínimo é 7 dias, ocorrências da mesma série nunca se sobrepõem.
- Ocorrências nascem RASCUNHO; publicar é por ocorrência (rota existente), onde o conflito é conferido de novo. A prévia e a criação conferem conflito contra a agenda atual.
- Conflito na criação: `TUDO_OU_NADA` (padrão, 409 CONFLITO_AGENDA com a lista por data) ou `PARCIAL` (cria as livres e devolve as puladas).
- Edição "esta" / "esta e as futuras": só ocorrências RASCUNHO/AGENDADO e com início no futuro; as demais são ignoradas e listadas. Campos: título, observações, cachê, áreas, artistas, hora de início, duração. Mudar a DATA de uma ocorrência é por `PUT /shows/:id` (continua ligada à série).
- Cancelamento: escopos SERIE / ESTA / ESTA_E_FUTURAS, motivo obrigatório; só RASCUNHO/AGENDADO (não iniciadas); as demais ficam como estão.
- Permissões: reutiliza `shows.gerenciar` (criar/editar/cancelar), `shows.visualizar` (ler), `shows.custos.gerenciar` (cachê). Sem permissão nova.

## O que será implementado
Migração 20270132 (show_serie, show_serie_excecao, colunas serie_id/serie_data em show_evento); arquivos `shows-recorrencia.*` (esquema, repositório, serviço, controlador, rotas, calendário); rotas `/shows/series/...`; testes (calendário, serviço, API, matriz de rotas, migração); contrato em `contrato-fase4-recorrencia.md`.
