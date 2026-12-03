# DEPOIS-3 (verificacao dirigida) - harness a11y3.mjs, saida em scratchpad\scw\depois3\a11y3.json
Build dev-local do working tree; nada para siittools (so fonts.googleapis, bloqueada). Obs: 1a execucao perdeu a API (3611 caiu), refeita com SKIP_BUILD=1; resultados abaixo sao da 2a.

## 1. Sidebar item ativo apos carga direta - FALHOU
Nav 93-705 (1440x900) / 93-525 (1280x720), espera 800 ms:
- 1440 /fiscal/configuracoes/catalogos: ativo "Tabelas Fiscais" top 1336 bottom 1372 -> FORA; navScrollTop 0
- 1440 /estoque/movimentacoes: "Movimentacoes" 831-871 -> FORA; navScrollTop 0
- 1440 /vendas/abc: 453-489 -> dentro; navScrollTop 0
- 1280 /fiscal/...catalogos: 1163-1199 -> FORA; navScrollTop 173 (rolou, mas pouco)
- 1280 /estoque/movimentacoes: 805-845 -> FORA; navScrollTop 26
- 1280 /vendas/abc: 453-489 -> dentro
Clique em grupo (1440, /estoque/movimentacoes): grupo "Configuracoes" (18 colapsados); scroll antes 0, apos rolar ate o botao 787, apos clique 787 -> NAO pulou de volta (OK, tolerancia 2 px).
Conclusao: o defeito de depois2 persiste (item ativo fora da area visivel em 4 de 6 casos). Causa provavel inalterada: efeito do scrollIntoView em Sidebar.tsx roda antes de o grupo expandir.

## 2. Zoom 200% (720x450 @2x) - PASSOU
scrollWidth/innerWidth: /cadastros/produtos/novo 720/720; passo 3 Venda 720/720; dashboard 720/720; /cadastros/produtos 720/720 (so a tabela min-width 720 excede dentro de .tabela-dados__rolagem, rola internamente, esperado). Cabecalho: icone (x 12-68) e titulo (x 84-708) lado a lado; captura conferida (Read). Titulo "Novo item" cabe em 1 linha (nao precisou quebrar; altura 36 = 1 linha).

## 3. Axe passo 3 Venda (1440x900, etapa confirmada "3 Venda") - PASSOU
serious/critical: 0 violacoes (lista vazia); .item-form__forma-selo presente (1 no) sem color-contrast.

Encerramento: parar.mjs executado; 3611/5611 sem LISTENING (netstat). Nada editado em apps/restaurant nem docs/.

## Reverificação 17:xx (depois4)
Build dev-local novo do working tree (Sidebar.tsx com 2 rolagens: rAF + 450 ms); espera de 1,2 s; script a11y4.mjs (so checagem 1). Saida: scratchpad\scw\depois4\a11y4.json.
| Caso | item (top-bottom) | nav | navScrollTop | Resultado |
|---|---|---|---|---|
| 1440 /fiscal/configuracoes/catalogos | 669-705 | 93-705 | 667 | PASSOU (rente a borda) |
| 1440 /estoque/movimentacoes | 665-705 | 93-705 | 166 | PASSOU |
| 1440 /vendas/abc | 453-489 | 93-705 | 0 | PASSOU |
| 1440 /cadastros/produtos | 437-477 | 93-705 | 0 | PASSOU |
| 1280 /fiscal/configuracoes/catalogos | 489-525 | 93-525 | 847 | PASSOU (rente a borda) |
| 1280 /estoque/movimentacoes | 485-525 | 93-525 | 346 | PASSOU |
| 1280 /vendas/abc | 453-489 | 93-525 | 0 | PASSOU |
| 1280 /cadastros/produtos | 437-477 | 93-525 | 0 | PASSOU |
| /financeiro (ambos) | sem aria-current | - | 0 | N/A (rota nao e item do menu) |
Clique em grupo (1440, estoque/movimentacoes, "Configuracoes"): scroll 166 -> 787 (manual) -> 787 apos clique: nao pulou de volta (OK).
Captura: scratchpad\scw\depois4\sidebar-fiscal__1280.png (conferida: "Tabelas Fiscais" visivel, colado no limite inferior do nav). Unica requisicao externa: fonts.googleapis (bloqueada). parar.mjs executado; 3611/5611 livres.
