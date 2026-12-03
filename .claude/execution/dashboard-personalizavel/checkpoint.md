# Checkpoint — Dashboard personalizável (Fases 0–3)

Plano aprovado: `C:\Users\Usuario\.claude\plans\pasted-content-id-c10b-plano-whimsical-squirrel-of-35f26c15-bca6-4ec2-a1ee-3e1f5ed74222.md`. Sem commit, sem push, sem migração aplicada em dev/produção.

## Estado (27/11/2026)

| Parte | Estado |
|---|---|
| Fase 0 auditoria | feita (premissas do plano conferidas; ver plano) |
| Fase 1 servidor (migração `20270146_dashboard_paineis`, painéis, flag, permissões `dashboard.painel.editar/gerenciar`) | implementada; tsc limpo; 126/126 testes da rodada ampla + 42/42 após ajustes da revisão |
| Fase 3 servidor (`POST /dashboard/widgets/consultar`, catálogo, 13 widgets) | implementada e testada com banco de teste `fs_dashboard_personalizavel_teste` |
| Revisão de segurança (reviewer-sonnet) | feita: sem achado alto; corrigidos `config.filial` sem teto e `layouts.desktop` gigante; flag documentada como gate de exibição (WIDGETS.md) |
| Fase 2 front (grade, editor, flag, despachante `Dashboard.tsx` → `DashboardClassico`/`DashboardPersonalizavel`) | implementada; typecheck, 1259 testes e `build:local` passaram; **não validada no navegador** |
| Fase 3 front (ligar 13 widgets ao lote) | implementada; typecheck, 1271 testes, `build:local` ok |
| Roteiro no navegador (banco isolado, Chrome) | 10 cenários passaram (flag, permissões, edição mouse/teclado, 3 larguras, conflito 409, erro parcial, isolamento); achados de apresentação corrigidos depois (widgets h=2 cortados via container query, mensagem sem catálogo, padrões de vendas 7d/comparar) — **CSS corrigido ainda não reconferido no navegador** |

## Decisões
- `react-grid-layout@2.3.0`; alias de `prop-types` em `apps/restaurant/backoffice/vite.config.ts` (a guarda do `build:local` reprovava a URL `fb.me` do pacote). Fora do escopo pedido; reavaliar.
- `pedidos_recentes` só exige `venda.visualizar` (igual à rota atual); os outros 3 de vendas exigem também `analise_vendas`.
- Painel padrão é virtual (id null) até o usuário salvar; salvar cria o painel principal.

## Pendências
- Roteiro no navegador (3 larguras, mouse e teclado, conflito entre duas abas, erro parcial).
- Aplicar migração `20270146` no banco de dev (decisão do usuário).
- Ativar a flag (`PUT /dashboard/personalizacao`) e conceder `dashboard.painel.editar` nos usuários.
- Opcionais da revisão: auditar quem perde o principal; `AND revision = ?` defensivo no `UPDATE`.
- Fases 4–5 (modelos, múltiplos painéis na UI, compartilhamento, homologação).

## Fases 4–5 — fechamento (27/11/2026)
- Front Fase 4: múltiplos painéis, menu de gestão, galeria de modelos, compartilhar/excluir; typecheck, 1288 testes, `build:local` ok (reconferido após o último ajuste de CSS).
- Revisão de segurança da Fase 4: sem achado alto; corrigidos M1 (filial fixa copiada do publicador → 'contexto', título personalizado limpo junto), M2 (semáforo `floor((pool-1)/3)`, timeout 503), nome duplicado de modelo (409), ids e testes. Servidor: tsc limpo, 95/95 no módulo dashboard e 151/151 na rodada ampla.
- Roteiro no navegador (banco isolado `fs_dashboard_roteiro2_teste`, apagado): cenários A–G passaram; 24 widgets abrem em ~2,3 s (headless), lote 21–162 ms, 25º widget barrado (UI e API 400). Corrigido o CSS do celular em edição (barra de posição fica estática em widgets baixos; os controles ficam visíveis só rolando dentro do widget).
- NÃO feito: migrações 20270146/20270147 em dev; licença `analise_vendas` em modo aplicar sem interceptação; toque em aparelho real; leitor de tela real; "Montar meu Dashboard" (seção 14 do plano); commit.

## Resolução das pendências (27/11/2026)
- Dev: migração `20270147` aplicada e permissões semeadas (`banco:migrar`, `banco:semear`; dev sem pendentes). **NÃO feito (bloqueado pelo classificador de permissões, não contornado):** conceder `dashboard.painel.editar/gerenciar` aos usuários do dev (ids 2, 3, 5) e ligar a flag `dashboard_personalizacao` — ver o relatório ao usuário.
- "Montar meu Dashboard": servidor (`GET /dashboard/montar/areas`, `POST /dashboard/montar`, 150/150) e front (fluxo em 3 passos); roteiro 3 no navegador passou em todos os cenários (montagem, celular em edição, conflito, licença `analise_vendas` em modo aplicar sem interceptação, regressão). Front: typecheck, 1299 testes, `build:local` ok.
- Controles no celular: layout derivado md/sm com altura mínima 3 em modo edição (layout salvo desktop não muda). Texto do conflito esclarecido.
- `package-lock.json`: diff só do `react-grid-layout` e dependências. Alias `prop-types` em `vite.config.ts` mantido (stub seguro com React 19; alternativa seria liberar a URL na guarda do bundle).
- Menores abertos: texto "precisa de atenção necessária" (`dashboard.montador.ts:27`), plural "1 de 1 widgets", foco após erro do montador, aviso antecipado do limite de painéis, rodapé cortado em widgets baixos no celular (rolagem interna por projeto).

## Sem limite de painéis (27/11/2026, pedido do usuário)
- Removido o limite de 10 painéis pessoais (servidor e front; código `LIMITE_PAINEIS` extinto). Mantidos: 24 widgets/painel, 64 KB/documento, 50 modelos compartilhados. `nomeUnico` correto para qualquer quantidade (inclui corte em 120). Seletor de painéis: abas até 6, busca acima disso.
- Testes: servidor 163/163 (dashboard + migrações + esquema + permissões), tsc limpo; backoffice typecheck limpo, 1301 testes, `build:local` ok.
- Texto de áreas/ modelo e rótulos "N de M widget(s)" corrigidos; foco vai ao alerta do montador.
- ABERTO no dev: conceder `dashboard.painel.editar/gerenciar` a supremo (3) e willy (5) e ligar `dashboard_personalizacao` — o classificador de permissões negou a gravação direta duas vezes; o usuário precisa liberar ou fazer pela tela/API. Administrador (2) já tem as duas permissões (semeadura).

## Fase 4 servidor (27/11/2026): modelos, duplicar, compartilhados
- Migração nova `20270147_dashboard_modelos` (+down): amplia o CHECK de ações do histórico. NÃO aplicada em dev/produção.
- Rotas: `GET /dashboard/modelos`, `POST /dashboard/paineis/de-modelo`, `POST /dashboard/paineis/:id/duplicar`, `POST /dashboard/modelos`, `DELETE /dashboard/modelos/:id`. Contrato em `modulos/dashboard/WIDGETS.md` ("Modelos").
- Arquivos: `dashboard.modelos.ts` (modelos do sistema e funções puras), `dashboard.modelos.servico.ts`, `dashboard.concorrencia.ts`, e ajustes em repositório/serviço/esquema/controlador/rotas de painéis.
- Endurecimentos: REMOVEU_PRINCIPAL, `AND revision = ?` no UPDATE, padrão virtual calculado sob a trava.
- Testes: 143/143 (dashboard + migrações + esquema + permissões), tsc limpo, banco `fs_dashboard_modelos_teste` (apagado ao fim).
