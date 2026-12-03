# T - validação final da entrada fiscal (item 8) - 16/11/2026

Sem commit/push. Nada em produção, nenhum evento fiscal real, nenhum host externo. Scripts e capturas em `C:\rerd\foodsystem\foodsystem\.claude\execution\entrada-nfe\t-validacao-final\` (160 PNG, 22 MB; podem ser apagados se não quiserem versionar imagem). Resultados brutos por célula: `matriz-<itens>-<largura>.out` (e `-retomada.out`), `cenarios-api-*.json`, `fase0b.json`, `reprocesso-ui.json`, `a11y-dialogos.json`, `regressivo.json`. Checklist Android/Tauri: `C:\rerd\foodsystem\foodsystem\.claude\execution\entrada-nfe\checklist-android-tauri.md`.

## Desvio importante do pedido: a NF-e real não estava disponível
O XML real usado no T12c (e os derivados do scratchpad) não existe mais na máquina (busca em `C:\Users\Usuario` e `C:\rerd`, sem resultado). Em vez de derivar do XML real, as notas foram **geradas pelo fixture de NF-e recebida do repositório** (`testes/nfe-recebida-teste.ts` + `itemNfe`), assinadas pela AC de TESTE, com 5, 30 e 100 itens (100 por geração direta de `det`, não por replicação do XML real). Perde-se a fidelidade da estrutura fiscal real (IBS/CBS, CFOP, etc.); mantém-se a assinatura válida, o destinatário (CNPJ fictício da filial de teste), os fatores (UN, SC de 50 kg, CX), o lote (rastro) e os valores. Notas: valores e quantidades conhecidos, o que permitiu conferir o Core item a item.

## Ambiente
- Banco isolado `restaurante_teste_entrada_fv` (+ `_fiscal`), todas as migrations atuais só nele (`prepararBanco`); API real na 3812, AN simulado, controle de teste na 3813 (só SELECT, falha do Core e letra morta), estático na 5812 com repasse de `/api`, Chrome + playwright-core 1.56.1 + axe-core 4.10.2.
- Build: `npm run build:local -- --outDir <scratchpad>/fv/dist --emptyOutDir` (modo `dev-local`, `tsc --noEmit` incluído, guarda do bundle rodada pelo próprio script). Não li `deploy/` nem acessei host de produção.
- Guarda `infra/scripts/build/guarda-bundle-dev.mjs`: no bundle, "23 arquivo(s) conferidos contra 5 host(s) de produção", saída 0; com `--fontes` nos meus 18 scripts (`*.mjs`, `*.cjs`, `*.sh`), saída 0.
- `FISCAL_REPROCESSO_MANUAL_MAX=2` e `ESPERA_MS=20000` na API de teste.
- Encerramento: API (`sair` pelo controle), estático (taskkill do PID da 5812), nenhum Chrome restante; bancos `restaurante_teste_entrada_fv` e `restaurante_teste_entrada_fv_fiscal` apagados pelo nome exato (`limpar.cjs` imprimiu "apagado" nos dois); pastas de perfil do Chrome e build removidos do scratchpad.

## Parte 1 - código (feito)
`reprocesso.motivo.mensagem` aparece quando `reprocesso.esgotado`, com ausência tratada (sem `motivo`, `null`, só espaços ou não esgotado = nada).
- `apps/restaurant/backoffice/src/paginas/fiscal/entrada/logicaAcompanhamento.ts`: nova função pura `mensagemMotivoEsgotado`.
- `.../AcompanhamentoEntradaPage.tsx`: na linha (`data-testid="motivo-reprocesso-esgotado"`) e na gaveta ("Motivo do bloqueio", `data-testid="motivo-reprocesso-gaveta"`).
- `.../logicaAcompanhamento.test.ts`: um teste novo (6 casos).
- Rodado por mim: `npx tsc --noEmit` (backoffice) 0 erros; `npm test` (backoffice) 745 passam, 0 falham (inclui os 18 de `logicaAcompanhamento.test.ts`). Servidor e pacote de contratos não tocados.
- Verificado também no navegador (rp.7 e rp.8 abaixo): a mensagem real do servidor aparece na linha e na gaveta.

## Parte 2 - resultados

### Prontidão, rascunho de custo e flag (1366 px; `fase0.mjs`/`fase0b.mjs`)
(O log da primeira metade, `fase0.mjs`, não foi gravado em JSON porque o script quebrou depois; os resultados abaixo vêm do console da execução.)
| Cenário | Resultado |
|---|---|
| Prontidão antes: bloqueada pela regra de custo | PASSOU |
| Botão "Criar rascunho sugerido" sem perfil padrão na filial | **400 e sem campo para informar o perfil** (achado F0-1); com o perfil padrão gravado na configuração: rascunho criado (vigência = hoje, copiado da filial B, não publicado) |
| Publicação pelo fiscal (API) e prontidão depois: pronta | PASSOU (perfil padrão removido de novo depois) |
| Flag: default DESLIGADA no servidor (versão 0, tela antiga com o botão de ligar) | PASSOU |
| Cancelar o diálogo não liga; ligar pela tela grava `caixa_nova=true` (v1); recarregar mantém; "Voltar à tela anterior" desliga (v2) | PASSOU |
| Leitor e conferente (sem `fiscal.entrada.configurar`): não veem o controle; PUT = 403 | PASSOU (2 perfis) |
| Diálogo da flag por teclado (foco inicial em "Cancelar", Tab preso 12/12, Esc fecha, foco volta ao botão; desligar e ligar só com Enter) | PASSOU (`a11y-dialogos.json`, 10/10) |

### Matriz: importar, caixa, ciência, conferência, confirmar, estoque, Concluídas, reimportar (pela tela)
Passos por célula (`matriz.mjs`): 1 importar pelo campo de arquivo; 2 gaveta em "Precisam de ação"; 3 ciência + confirmação da operação (AN simulado); 4 conferência em página inteira + cabeçalho + reconhecimento do risco; 5 vínculos; 6 grade (ações visíveis, fator completo, sem sobreposição, página sem rolagem horizontal) + fator digitado/Esc + "Lotes e custo"; 7 revisão (custo da nota, 0 bloqueios); 8 confirmar; 9 integração RECEBIDO; 10 Core (1 recebimento, itens, quantidade × fator, custo total); 11 aba Concluídas; 12 reimportar ("Repetida", 1 documento); 13 confirmar de novo (sem novo recebimento).

| Itens | 390 | 768 | 1366 | 1920 |
|---|---|---|---|---|
| 5 | OK (16/16) | OK (17/17, com 2 abas) | OK (`matriz-5-1366`: 1ª passada 8 OK + falha do meu seletor; retomada 10/10) | OK (16/16) |
| 30 | OK (retomada 10/10)* | OK (retomada 10/10)* | OK (21 OK; falha só do axe A1, ver achado) | OK (16/16) |
| 100 | OK (15 OK)** | OK (14 OK)** | OK (18 OK; falha só do axe B1: `kbd` do shell) | OK (14 OK; processo terminou após o passo 12, sem passo 13 nem JSON) |

\* 1ª passada: 7 OK + 2 falhas do **meu script** (seletor `Abrir lotes ... item 1` casava com os itens 10 a 19; corrigido com `exact`; a retomada continuou da conferência já com vínculos, via `EID=`).
\** 1 ou 2 falhas por expectativa errada do meu script (contador "Só com pendência": os itens 1 a 5 de cada nota reaproveitam o vínculo da nota de 5 itens da mesma largura pelo código do fornecedor, o que é correto; e, em 100x768, a captura da gaveta foi feita enquanto dizia "Carregando…"). Nenhuma falha de produto nestas células. Em todas as células, Core conferido pelo banco: 1 recebimento, `itens = N`, 0 divergências em quantidade (× fator), custo unitário e custo total, `valor_total` = valor da nota.

Medidas da grade (25 linhas por página; 30 e 100 itens medem a mesma 1ª página): 390 e 768 = cartões (região 0 de rolagem, fator 120 px, 0 ações fora, 0 cortes, 0 sobreposições); 1366 = tabela com a região rolando 173 a 182 px, **coluna Ações fixa**, ações 0 fora da tela, fator 88 px, 0 cortes, 0 sobreposições; 1920 = tabela sem rolagem da região, idem. Página sem rolagem horizontal em todos (delta 0). Fatores digitados `12.345678` + Esc voltam ao valor original. "Lotes e custo" abre o detalhe inline (`aria-expanded`). Fator inteiro nas amostras (1.000000, 50.000000).

Reimportar: tela diz "Repetida", 1 documento; confirmar de novo: 200 sem novo recebimento (em todas as células que chegaram ao passo 13; a de 100 x 1920 não chegou).

### Cenários pela API (HTTP real; `cenarios-api.mjs`)
| Cenário | Resultado |
|---|---|
| Fluxo 5, 30 e 100 itens: upload, caixa, ciência/confirmação, vínculos em lote (UN=1, SC=50), custo = soma dos produtos, confirmar, RECEBIDO, Concluídas, Core item a item, reimportar (REPETIDA), confirmar de novo | 33/33 |
| CX com fator 12 (2 CX × 12 = 24 UN, custo 12,00, unitário 0,50) | OK |
| Lote do XML (LT2611A, validade 2027-06-30) previa + aplicar, e no Core | OK |
| Recuperação: Core fora → FALHA_DE_ENTREGA e letra morta → reprocesso com a causa presente falha → 429 imediato (espera) → Core de volta + espera → RECEBIDO; 1 recebimento, 5 movimentos; 2 auditorias com autor e justificativa | 7/7 |
| Limite: 2 manuais (limite 2), esgotado (restantes 0), `motivo { LIMITE_REPROCESSOS_ESGOTADO, mensagem }`, 3ª = 409 `limite_reprocessos`, escalar e tratar auditados sem zerar o contador, corpo com `max/limite/espera` = 400, 0 recebimentos | 7/7 |
| Concorrência do reprocesso (10 POST simultâneos, causa corrigida) | exatamente 1×200 e 9×409; 1 recebimento, 5 movimentos; contador 1; 1 auditoria |
| Concorrência da confirmação (10 POST simultâneos, Core ok) | 1 recebimento e 5 movimentos (não duplica) **mas 7×200 e 3×500** (achado F-5) |
| Confirmação 10× com o Core quebrado + letra morta + reprocesso | 1 recebimento, 5 movimentos |

### Reprocesso pela tela (acompanhamento, 1366 px; `reprocesso-ui.mjs`, 12/12)
Letra morta listada; contador "0 de 2 (2 restantes)"; justificativa curta recusada na tela (nada enviado); após 1 reprocesso "1 de 2 (1 restante) · Aguarde até dd/mm/aaaa hh:mm:ss" com o botão desabilitado e `aria-label` do motivo; passada a espera (20 s) o botão habilita sozinho; após o 2º, "limite atingido", botão desabilitado e **a mensagem do servidor na linha e na gaveta (Parte 1)**; Escalar e Marcar como tratada pela tela, auditados e contador intocado; histórico na gaveta sem ISO cru; **2 abas reprocessando ao mesmo tempo (Core ok)**: 1 recebimento, 5 movimentos, 1 reprocesso contado, RECEBIDO; a aba perdedora recebeu 409 (console).

### Duas abas confirmando (768 px, nota de 5 itens)
Ambas clicaram "Confirmar lançamento da compra" juntas: 1 recebimento e as duas telas terminaram em "já recebeu" (a confirmação levou 15,6 s nessa célula, contra 1,6 a 3,9 s nas demais).

### Acessibilidade e teclado
- Gaveta da caixa (30 itens, 1366): Tab 25/25 dentro; Shift+Tab ok; **Esc com diálogo sobre a gaveta fecha só o diálogo** e o foco volta a "Ciência da operação"; Esc fecha a gaveta e o foco volta a "Abrir a NF-e ..."; região rolável da caixa com `role=region`, `aria-label`, `tabindex=0`; 0 botões sem nome; 5 abas com `role=tab`.
- Grade de 100 itens (1366): região rolável com `role/aria-label/tabindex`; (B3 e B4 passaram na execução: Tab em 12 paradas todos visíveis, nenhum sob a coluna fixa; setas rolam a região).
- Diálogos: flag e ação do acompanhamento: foco entra no diálogo, Esc fecha, foco volta ao botão que abriu (`a11y-dialogos.json`).
- axe (WCAG A/AA), só o que é da entrada (fora do shell): estrutural limpo, **exceto `listitem` em `.caixa__resultados > li`** (achado F-1). `color-contrast` restante: 1 a 4 nós por tela, o botão primário laranja e, em 1 caso, o `kbd` do atalho de busca (global; já listados no T de 16/11 como pendência de design).
- Leitor de tela real: **não verificado** (só axe e inspeção de roles/aria).

### Regressivo das 4 larguras (caixa, acompanhamento, prontidão; `regressivo.mjs`, 12 combinações)
Página sem rolagem horizontal em todas (0); regiões rolantes sempre focáveis e rotuladas; axe estrutural limpo; 10 passaram. As 2 "falhas" (caixa a 390 e a 768) são o controle do script "nada fora da tela": 3 e 1 controles da **lista de abas** ficam fora da borda quando se seleciona "Todas" (a lista de abas rola por dentro; a aba primeira some à esquerda). Não é erro de layout, é observação (ver achados).

## O que eu vi nas capturas (abri estas; as demais foram conferidas só por medida)
Abertas e examinadas: `f0-caixa-nova-ligada.png`; `m-5x1366-6-grade.png`, `m-5x768-6-grade.png`, `m-5x390-6-grade.png`; `m-100x1366-6-grade.png`, `m-100x1920-6-grade.png`, `m-100x768-6-grade.png`, `m-100x390-6-grade.png`; `reg-acompanhamento-768.png`; `reg-caixa-390.png`; `rp-4-esgotado-linha.png`; `rp-7-duas-abas-aba2.png`.
- 1366: a grade mostra Item, Qtd. na NF-e, Movimenta, Produto (com "Trocar"), Fator inteiro (`1.000000`, `50.000000`), Custo unitário e **Ações ("Lotes e custo") visíveis na coluna fixa** sem rolar; "Qtd. em estoque" e "Situação" ficam sob a coluna fixa (cabeçalho "QTI EST" cortado), como já documentado.
- 1920: todas as colunas visíveis, incluindo Situação e Ações; painel lateral de Pendências com o aviso de autorização não verificada; sem sobreposição.
- 768 e 390: cartões, rótulo por campo, fator de 120 px inteiro, "Lotes e custo" na base do cartão. A 390 a barra fixa "0 bloqueios · 1 aviso — ver pendências" cobre o pé do cartão no recorte da captura (não verifiquei se a página tem folga no fim). O texto de ajuda de teclado fala em "coluna Ações fixa à direita" mesmo nos cartões, onde não se aplica.
- Acompanhamento a 768: a coluna **Situação aparece cortada e Ações (Detalhe, Reprocessar, Tratar, Escalar) fica fora da tela** até rolar a tabela por dentro (achado F-3).
- Acompanhamento a 1366 (`rp-4`): contador e botões de ação visíveis; "Nova tentativa feita, mas a entrega ainda falhou." em toast.
- `rp-7` (aba2): uma entrada **Concluída** mostra "Reprocessos manuais: 1 de 2 (1 restante) · Aguarde até ... para reprocessar de novo" (achado F-4).
- Caixa a 390: com "Todas" selecionada, as primeiras abas ficam fora da vista (lista de abas rolada); "Voltar à tela anterior" parece texto simples, sem aspecto de botão.

## Parte 3 - API real do dev: NÃO executada (parada por falta de credencial)
- O servelocal do dev está no ar em `http://127.0.0.1:3000` (`PORT=3000` do `.env` local; `/saude`: `situacao: ok`, `versao 1.2.0`, banco e fiscal conectados, segundo plano rodando). O processo (tsx, `src/servidor/servidor.ts`) iniciou às 11:26:52, **depois** da última edição dos arquivos da entrada no servidor (09:51), então tudo indica que roda o código novo; **não confirmei por API** (sem login só vejo 401 em qualquer rota de `/fiscal`).
- Credenciais: o `.env` local do servidor tem `ADMIN_EMAIL`/`ADMIN_PASSWORD` (não impressos). **Uma** tentativa de `POST /autenticacao/entrar` com eles: **401 "Credenciais inválidas"**. Parei aí, como instruído: nenhum GET autenticado, nenhuma alternância da flag, nenhum usuário criado, nenhuma senha alterada. Efeito colateral possível: uma tentativa de login falha registrada na auditoria/limites do dev.
- Pendente (precisa de uma credencial de dev informada pelo usuário): lista da filial de teste não operacional, GET de contadores/prontidão/acompanhamento/flag (default desligado), UMA alternância da flag e reversão com conferência por GET e checagem da auditoria, e a abertura da caixa nova contra o dev. O script `t-validacao-final\dev-leitura.mjs` está pronto (lê credencial do `.env` local, só GET, nunca imprime senha); a alternância não está implementada nele.

## Parte 4 - Android e Tauri
`C:\rerd\foodsystem\foodsystem\.claude\execution\entrada-nfe\checklist-android-tauri.md`. Conclusão com evidência: **a Retaguarda é empacotada no Tauri 2 (Windows NSIS e projeto Android) e a tela fiscal de entrada vai junto**, sem ramificação por plataforma. A lista cobre WebView, teclado/foco, rolagem, coluna fixa, safe areas (o app não usa `env(safe-area-inset-*)`), impressão (nenhuma na entrada), seletor de arquivo e salvamento de XML, `localStorage` só da filial e flag do servidor. **Nada foi executado em WebView, aparelho ou instalador.**

## Achados
- **F-5 (backend, médio): 3 de 10 confirmações simultâneas respondem 500.** Não duplica (1 recebimento, 5 movimentos), mas o `SELECT ... FROM fiscal_entrada WHERE id = ? FOR UPDATE` estoura o `lock_timeout` do PostgreSQL (`55P03`) e a rota devolve "Erro interno do servidor". Esperado: 200/409 (ou 503 com nova tentativa). Visto também em 1 célula da matriz (confirmação de 15,6 s com duas abas). Não alterei o servidor.
- **F0-1 (UX, baixo/médio):** o botão "Criar rascunho sugerido da regra de custo" devolve 400 ("Informe o perfil de operação (a filial não tem perfil padrão configurado)") e a tela não tem onde informar o perfil; só funciona depois de gravar o perfil padrão na configuração. (Contornei gravando o perfil padrão e removendo depois.)
- **F-1 (a11y, baixo):** `listitem` do axe em `.caixa__resultados > li` (item de lista sem `ul/ol`) na caixa nova, com a gaveta aberta.
- **F-3 (responsivo, médio):** acompanhamento a 768 px não mostra a coluna Ações sem rolar a tabela por dentro (sem coluna fixa como a da grade); a tabela é focável e rotulada, mas as ações de reprocesso ficam fora da vista.
- **F-4 (UX, baixo):** entrada já **Concluída** continua mostrando o contador de reprocessos com "Aguarde até ..." (a condição de exibição inclui `manuais > 0`).
- Observações menores: lista de abas da caixa a 390 rola por dentro e some a aba 1 quando outra é selecionada; "Voltar à tela anterior" sem aspecto de botão; texto de ajuda de teclado sobre "coluna Ações fixa" aparece também nos cartões.
- Ambiente de teste (não é defeito do produto): a API de teste (`aplicacao.listen`) não roda o segundo plano, então a reentrega automática do outbox não acontece; a recuperação foi feita pela letra morta e pelo reprocesso manual. Cliente HTTP do Node reutilizando conexão causou `ECONNRESET` pontual nos meus scripts (corrigido com `connection: close`).

## O que rodou e o que não
Rodou: Parte 1 (tsc, 745 testes do backoffice, teste novo); build local com guarda do bundle e das fontes; matriz 5/30/100 × 390/768/1366/1920 pela tela (com a ressalva de que a de 100×1920 parou no passo 12 e que 30×390, 30×768 e 5×1366 foram completadas por retomada); cenários da API (fluxo, CX, lote, recuperação, limite, concorrência); reprocesso pela tela; 2 abas na confirmação (768) e no reprocesso; axe e teclado (gaveta, grade de 100, diálogos); regressivo de 12 combinações; leitura do repositório para a Parte 4.
Não rodou / não verificado: **Parte 3** (parada por credencial); notas derivadas do XML real (indisponível); vínculos de 30 itens por sugestões na tela só a 1366 (nas outras células de 30 e 100 foram aplicados em lote pela API; as de 5 itens passam pela tela em todas as larguras); cenários de 5 itens com lote e CX só pela API (não pela tela); distribuição do AN promovendo AUTORIZADA (a entrada ficou `habilitada=false`, upload = não verificada + reconhecimento do risco); leitor de tela real; navegadores além do Chrome; Android/Tauri/WebView; capturas não abertas por mim (as 30 itens, a maioria das demais); `fiscal.arquitetura.test.ts` (não rodei nem toquei; a falha pré-existente "o Core não importa o módulo fiscal" é de outras sessões); suíte do servidor.
