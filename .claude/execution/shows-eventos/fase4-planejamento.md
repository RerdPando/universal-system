# Fase 4 — planejamento (W3b, servidor) — 25/11/2026

## 1. O que o plano diz (fonte: docs/plano-modulo-shows-eventos)

| Item | Texto | Onde |
|---|---|---|
| Fase 4 (3 itens) | "Simulador de ponto de equilíbrio e despesas previstas; alertas de orçamento." / "Planejamento de estoque por categoria; preferências **agregadas**, não dados pessoais." / "Mensagens de preparação e indicadores de confiança (CMV, número de noites comparáveis)." | PLANO-COMPLETO.md:1242-1244; docs/11-roadmap-tarefas.md:69-71 |
| Visão | "simulador de ponto de equilíbrio; previsão de estoque e público, respeitando qualidade de dados" | PLANO-COMPLETO.md:52; docs/01:43 |
| Preferências | "Evitar inferir preferências individuais — o objetivo é padrão agregado de consumo da noite"; normalizar por 100 contas e avisar que conta não equivale a cliente; usar categorias do cadastro real | docs/07:65-69 |
| Baseline | mesma filial, dia da semana, janela, modalidade e área; excluir feriados e outros shows; mediana de pelo menos 4 datas; n < 4 = "Base insuficiente", sem percentual conclusivo; informar n, datas, método, excluídas; "diferença observada, não causalidade" | docs/07:71-75 (e doc 14, divergência) |
| Contribuição | K11 CMV (custo histórico), K12 custo incremental, K13 contribuição estimada; faltando CMV/custo: "Indisponível" ou "Parcial", não lucro com dados omitidos | docs/07:40-47 |
| Custo desconhecido | nunca zero | doc 14 / shows-resultados.servico.ts:134-179 |
| CMV | custo válido à época da venda, não custo atual | PLANO-COMPLETO.md:340-342 |
| Preparação | painel de preparação: informação prévia, artista/hora, cobrança configurada, pendências reais | PLANO-COMPLETO.md:138; docs/08:9 (checklist de preparação) |
| Estoque | integração Estoque/Financeiro exige coordenação explícita (não editar módulo de outra frente) | PLANO-COMPLETO.md:1259 |

O plano NÃO define: campo de orçamento por show, fórmula do ponto de equilíbrio, percentis dos cenários, formato das mensagens, janela de montagem. Nada disso foi inventado como requisito de produto; as suposições abaixo são mínimas e rotuladas.

## 2. Critérios de aceite (derivados)
1. Tudo é "simulação/estimativa", sem linguagem causal; dinheiro como string decimal.
2. Amostra < 4 noites comparáveis: sem projeção e sem cenários (`AMOSTRA_INSUFICIENTE`), nunca número inventado.
3. Custo sem valor (previsto 0 e sem realizado) nunca vira zero: ponto de equilíbrio `INDISPONIVEL` (mostra só o custo conhecido, separado).
4. Preferências só agregadas (categoria, artista, gênero); nenhum identificador de cliente, conta ou venda sai.
5. Escopo de filial (outra filial = 404), permissão `shows.resultados.visualizar`; valores de custo mascarados sem `shows.custos.gerenciar`; Cache-Control no-store.
6. Nada é gravado; nenhuma linha COUVERT; cobrança continua bloqueada.

## 3. Implementado
- `shows-planejamento.calculo.ts` (funções puras), `.repositorio.ts` (somente SELECT), `.servico.ts`, `.controlador.ts`, `.esquema.ts`; rotas `GET /shows/:id/planejamento` e `GET /shows/planejamento` (agregado por período). Sem migração (cálculo sob demanda; 20270133 não usada).
- Orçamento: sem campo no plano; é parâmetro opcional `orcamento` da requisição (simulação). Sem ele, não há alerta de "previsto acima do orçamento", só os alertas internos (realizado > previsto, custo sem valor).
- Cachê: `show_custo` é a fonte. Se não houver linha de categoria "cachê" e `show_evento.cache_previsto` > 0, entra uma linha virtual "Cachê (cadastro do show)" (evita dupla contagem).
- Couvert: só o parâmetro `couvert_simulado_por_conta` (rótulo "simulação"); a regra real de couvert não é lida e nada é lançado.

## 4. Suposições mínimas
- Cenários: conservador = percentil 25, base = mediana, otimista = percentil 75 das noites comparáveis usadas (n >= 4); interpolação linear, arredondada.
- Ponto de equilíbrio (incremental): contas necessárias = ceil(custo direto / (ticket x margem% + couvert simulado)); faturamento necessário = contas x ticket. Margem% = parâmetro informado ou (receita − CMV)/receita das noites com CMV completo.
- Planejamento de estoque: consumo por categoria por 100 contas (mediana por noite comparável) x contas esperadas (parâmetro, senão mediana das contas das noites); faixa = P25..P75. Preferência por artista/gênero = mediana por show ENCERRADO anterior do mesmo artista/gênero (mín. 2 shows, rotulado "poucos shows" abaixo de 4).
- Saldo de estoque atual: NÃO entregue. `item_estoque` tem unidades por item e o item vendido é prato/composição; somar por categoria não tem significado, e ler a composição é do módulo Estoque/Produção (outra frente). A resposta traz `estoque_atual.status = NAO_DISPONIVEL` e a mensagem "conferir estoque manualmente".
- Janela de montagem: não existe no modelo; não implementada.

## 5. Depende de cobrança/couvert real (NÃO implementado)
Couvert recebido/lançado real, pessoas registradas, K03/K10 com couvert.
