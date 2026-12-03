# T - pendencias do frontend da entrada (achados do T12), 16/11/2026

Sem commit. So frontend (backoffice). Flag por filial: NAO ligada (outro agente).

## Feito
1. A-3 acoes: `logicaAcompanhamento.ts` - `acoesPermitidas` oferece tratar/escalar so com `entrega.letra_morta_em` preenchido; fora dela so reprocessar (quando `reprocessavel`). 409 ao tratar/escalar agora diz "so entregas na letra morta...". Testes estendidos em `logicaAcompanhamento.test.ts`.
2. A-4 foco: `componentes/ui/Drawer.tsx` - ao abrir, foco vai ao titulo (tabIndex -1) em requestAnimationFrame, salvo se algo de dentro ja tiver o foco. Sem teste automatizado (sem DOM nos testes do backoffice).
3. A-6 grade 1366: `ConferenciaPagina.css` - painel de pendencias vira coluna recolhivel ate 1499 px (antes 1199), liberando ~360 px para a grade. NAO medido no navegador.
4. A-7: novo `historicoEntrada.ts` (+teste) e `HistoricoDaEntrada.tsx` (acao em portugues, dados em "Campo: valor", datas pt-BR, "Usuario N" / "Sistema"); usado na conferencia e na gaveta do documento. Datas do cabecalho e da revisao com `formatarData` (dd/mm/aaaa). Historico do acompanhamento com rotulo e usuario. A auditoria so traz o id do usuario (sem nome): rotulo neutro "Usuario N". Se o servidor passar a devolver o nome, ajustar `rotuloUsuarioHistorico`.
5. A-8: `configuracoes/comum/comum.tsx` (compartilhado, 17 telas fiscais) - `useFilialFiscal` lembra a escolha local em localStorage `fiscal.filialLocal` (try/catch, valida contra as filiais); filial global continua valendo mais e nao grava.
6. F-3: `PainelSugestoes.tsx` + `sugestoes.ts` - campo "Mesmo fator para as N escolhas sem fator" (so preenche as vazias) e memoria do ultimo fator por unidade da NF-e na pagina (preenche ao escolher, a pessoa confere; prévia continua obrigatoria). Testes em `conferencia/sugestoesFator.test.ts`.
7. A-5 contraste: o entrada nao tem CSS de selo de status nem kbd (sao `StatusBadge.css`/Topbar, paleta global, nao tocados). Corrigidos so textos pequenos da entrada: aba ativa da caixa, `.conf-link`, `.conf-situacao--ok` com `color-mix(var(--token) 70%, #000)`. Nao reexecutei o axe.

## Validado (rodou)
- `npx tsc --noEmit` (backoffice): 0 erros.
- `npm test` (backoffice): 682 passam, 0 falham.
- `vite build --outDir <scratchpad>/dist-fe`: ok.

## NAO rodou
- Passe com playwright/Chrome (API e banco isolados): nao feito (custo alto, maquina com pouca memoria). Nada foi verificado visualmente: foco do Drawer, grade a 1366, contraste (axe), seletor de filial apos recarregar, formatos do historico.
- Sem teste automatizado para Drawer e useFilialFiscal.

## Riscos / pendencias
- Drawer e comum.tsx sao compartilhados: o foco no titulo afeta todas as gavetas (ficam com foco no titulo, ring so com teclado).
- Entregas em "incidente" fora da letra morta nao tem mais tratar/escalar na tela (decisao do pedido); se o servidor passar a aceitar, ajustar `naLetraMorta`.
- Contraste do shell/selos/kbd segue pendente (paleta global).
