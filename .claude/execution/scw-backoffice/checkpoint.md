# Checkpoint — Structured Command Workspace (Backoffice)

## RODADA 2 — retificação pela especificação corrigida v2.0 (26/11/2026)
Plano: C:\Users\Usuario\.claude\plans\agora-precisamos-aplicar-um-crispy-garden-of-4ea049e0-ed9b-4c0f-8520-9f40d7ad39e5.md
Spec mandatória: docs/SCW-BACKOFFICE-ESPECIFICACAO-CORRIGIDA/ (imagem oficial referencias/REFERENCIA-VISUAL-OFICIAL.png + 00–07).
A spec antiga (docs/especificacao-design-backoffice/) foi marcada com SUPERADO-NAO-UTILIZAR.md (não apagada).

Decisões do usuário (rodada 2): hero escuro sem foto (nome empresa/filial + frase fixa + CTA claro p/ Relatórios só com permissão/licença);
primário no workspace = grafite preenchido; atalhos em tile (≤6 destinos reais filtrados por permissão+licença);
commits locais: checkpoint da rodada 1 + um por fase; sem push. Usuário pediu máximo paralelismo.

### Estado — CONCLUÍDA tecnicamente (26/11/2026), não homologada com usuário real
- [x] F0 EOL/mojibake ok; checkpoint da rodada 1 = **21043800**
- [x] F1 tokens = **d988724f**; contraste: todos os pares passam
- [x] F2 shell + componentes = **c11297fa**; F3 Visão geral + Produtos = **9d417036**; F4 famílias = **5ac51b8d**
- [x] Revisão visual 1 → correções **b3c3a076**; revisão 2 → polimento **efad7694**; revisão final → **b899c114**
- [x] typecheck ok; npm test 1219/1219; 84 telas × 6 larguras sem falha; axe 0 (10 telas); rodapé 0 px coberto; Precificação cabe em 1440
- [x] relatorio.md (v2), LEIAME.md, evidências em evidencias/v2/ (PNG não versionado), memória atualizada
- [x] 27/11: sidebar em toda a lateral + workspace encaixado (LayoutAdmin.css, Sidebar.css; >= 901 px); capturas v2g ok, axe 0, rodapé 0 px
- [x] 27/11: rolagem dentro do workspace (>= 901 px; documento fixo na altura da tela), utilidades/rolagem.ts nos 4 window.scrollTo; harness rolagem.mjs ok em 1920/1440/1024/zoom200, rodapé 0 px em 1440, axe 0, 1219/1219
- Sem push. Ferramentas: alinhar-eol.cjs + eol-misto.cjs (arquivos com LF/CRLF misturados) + mojibake.cjs antes de commitar; scratchpad\commit-scw.sh (índice temporário, aborta se houver caminho fora do escopo)

### Regras
- Só apps/restaurant/backoffice/ e .claude/execution/scw-backoffice/ (+ o marcador SUPERADO). PDV tem alterações de OUTRA sessão (Caixa.css, IndicadorCaixa.tsx, Topbar.*, PdvPage.css, CabecalhoContexto.tsx): não tocar.
- Commit: índice temporário (GIT_INDEX_FILE) + read-tree HEAD + add só dos meus caminhos + commit-tree + update-ref + `git reset -q -- <caminhos>`; rodar alinhar-eol.cjs e mojibake.cjs antes.
- vite build/roteiros: --mode dev-local; nada pode sair para siittools.
- Um processo pesado de navegador por vez (RAM).

## RODADA 1 (histórico, direção visual superada)
Verde #2D7039 como ação, cards planos. P0–P7 concluídos; typecheck ok; 1219/1219; axe 0 no piloto. Detalhes em relatorio.md (versão da rodada 1, a reescrever), baseline.md, depois*.md.
Decisões funcionais do piloto mantidas (aprovadas pela v2): CTA único e Cancelar no rodapé sticky; erro de carga ≠ vazio com "Tentar novamente"; ResumoErros; erro em descricao_detalhada; criação conforme permissão real.
