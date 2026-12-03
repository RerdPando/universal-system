# T12c - NF-e real adaptada, fluxo positivo completo (16/11/2026)

Ambiente: banco isolado `restaurante_teste_entrada_t12c` (+ `_fiscal`, apagados ao fim pelo nome), API real (porta 3512), AN simulado, Vite proprio (5512), playwright-core com o Chrome. Nada tocou no dev nem na SEFAZ. Sem commit.
Scripts: `.claude/execution/entrada-nfe/t12c-roteiro/` (`derivar.cjs`, `api-t12c.cjs`, `fluxo-api.mjs`, `ui-1..5.mjs`, `limpar.cjs`). Saidas: `fluxo-api-final.out`, `ui-5b.out`. Derivados e capturas (scratchpad, nao versionados): `C:\Users\Usuario\AppData\Local\Temp\claude\35fd4325b70e4ebd\82255936-e986-4e91-b0e1-cdf0f99bdf68\scratchpad\t12c\xml\` e `...\t12c\shots\`.
Historico: a sessao anterior caiu (PostgreSQL do servidor ficou ~25 min em recuperacao apos crash, e depois a trava do modelo de teste); retomado, banco recriado do zero.

## Notas derivadas (NAO autenticas)
Do XML real (NF-e 55, emitente cerealista TO, 2 itens, NCM/CFOP 5929/CSOSN/PIS 49/IBS-CBS reais) por `derivar.cjs`: destinatario trocado pelo CNPJ da filial de teste (sem CPF e sem endereco), nNF/cNF/chave/DV novos (UF 17, serie 21, aamm 2611), data = agora-2h, tpAmb=2 (ambiente da filial), totais e IBS/CBS recalculados, NFref e infAdic removidos (texto de teste), reassinadas com certificado do CNPJ do emitente emitido pela AC de TESTE (a cadeia de teste, nao a ICP real), protocolo com verAplic `DERIVADA-T12C` e digVal = DigestValue. Variantes: (a) 2 itens; (b) item 1 em CX (fator 12); (c) rastro/lote LT2611A no item 1; (d) 30 itens (replicas com cProd/xProd distintos, GTIN "SEM GTIN"). Assinatura e leitura conferidas antes de subir. Dado pessoal: nenhum CPF/nome/chave completa registrado aqui.

## Resultado pela API (HTTP real) - `fluxo-api-final.out`: 87 PASSOU, 2 FALHOU
Os 2 FALHOU sao expectativas erradas do proprio roteiro no caso d (esperava 30 itens sem vinculo; os itens 1 e 2 ja tinham vinculo gravado pela confirmacao de a-c, entao eram 28). Corrigi o roteiro (28), NAO reexecutei apos a correcao; o resto do caso d passou.
- T10: prontidao antes (bloqueio de regra de custo, `rascunho_sugerido_disponivel: true`), rascunho sugerido (201, RASCUNHO, copiado da filial B, nao publicado), prontidao segue bloqueada so com o rascunho, publicacao, prontidao depois = pronta; leitor recebe 403.
- Por caso a/b/c/d: upload 201 (autentica, destinataria, NAO_VERIFICADA), aparece em Precisam de acao, ciencia 210210 e confirmacao 210200 no AN simulado (exatamente 2 pedidos), reconhecimento do risco na conferencia, cabecalho, vinculos/fator/lote, sem pendencias, custo do servidor = soma dos vProd, confirmar 200, integracao `RECEBIDO`, aba Concluidas, Core com 1 recebimento.
- Core conferido: a) 10 UN a 18,00 e 5 sacos de 50 kg a 72,00 -> 250 KG a 1,44; b) 10 CX x 12 = 120 UN a 1,50; c) lote LT2611A com validade 2027-06-30; d) 30 itens, custo total 5580,00; saldos finais batem (item UN 160, KG 1500, lote 10).
- Idempotencia: reimportar = 200 REPETIDA (1 documento); confirmar de novo = 200 sem novo recebimento (1 antes e depois); confirmada nao muda (409). Negativos: leitor sem confirmar/manifestar/importar (403); usuario so da filial B = 404 em documento, conferencia, confirmar e upload; XML da filial A para a B = 422; XML adulterado = 422 "assinatura nao confere".
- Tempos da API (ms): d (30 itens): upload 1342, ciencia 2115, abrir conferencia 270, sugestoes 385, previa do lote 84, aplicar lote 171, itens total 754, confirmar 724, upload->RECEBIDO 9501. a/b/c: confirmar 4070/129/4421 (a primeira confirmacao paga o aquecimento), upload->RECEBIDO 9-17 s (inclui a espera pela entrega ao Core pelo outbox).

## Resultado pela tela (1366 e 390), notas ui-a (2 itens) e ui-d (30 itens)
- ui-a: importar pela caixa (Aceita), gaveta, Ciencia e Confirmar a operacao (DB: 210210 e 210200 REGISTRADA), conferencia (vinculos reaproveitados, "vinculo pelo codigo do fornecedor"), custo R$ 540,00, reconhecer o risco, revisao, confirmar (1,5 s) com "O estoque ja recebeu"; 390 px sem rolagem horizontal.
- ui-d: importar, ciencia + confirmacao, cabecalho, Buscar sugestoes, escolher a 1a sugestao dos 28 itens com fator (1 ou 50), previa + aplicar 28, revisao "30 de 30" R$ 5.580,00, confirmar (4,1 s) e estoque recebido. Tempos da tela (scriptados, nao humanos): sugestoes 5,2 s, previa 1,8 s, aplicar 3,7 s, bloco de itens 33,9 s, confirmar 4,1 s. 1366 e 390 sem rolagem horizontal. A rodada de ui-d foi em duas execucoes (retomada apos erros do proprio script: escapes de regex e fator exigido por escolha); a segunda (`ui-5b.out`) completou todo o trecho de itens/confirmacao; a primeira ja tinha feito importacao, manifestacao e reconhecimento.
- Capturas: `shots\ui-a-*.png`, `shots\ui-d-*.png`.

## Achados
- F-1 (comportamento, nao corrigido): o rascunho sugerido nasce com vigencia = hoje; uma nota com data_entrada anterior fica bloqueada ("Sem versao publicada vigente em ..."). Contornado passando `vigencia_inicio`. Vale um aviso/default na tela de rascunho sugerido.
- F-2 (esclarecimento): vinculos so passam a existir depois da confirmacao; o PUT do item na conferencia nao reaproveita para outra nota em rascunho. Nao e defeito, so expectativa.
- F-3 (UX): a tela de sugestoes exige um fator manual por escolha quando o item vem de unidade diferente (SC0050) e nao ha fator sugerido; com 28 itens e trabalhoso (a API aplica em lote com o fator informado).
- F-4: a distribuicao (rodada do AN) nao rodou: com a entrada `habilitada=false` nao existe linha em `fiscal_distribuicao`. Logo o upload ficou NAO_VERIFICADA e a confirmacao exigiu o reconhecimento do risco. A promocao a AUTORIZADA pelo resumo do AN NAO foi exercitada nesta rodada.
- F-5: ciencia depois da confirmacao exibe corretamente "(655)", e a ciencia repetida "(594)" na gaveta; nenhum defeito.
- Console/HTTP do navegador: sem erros alem dos 404 estaticos ja conhecidos (A-9 do T12).

## Correcao (dominio/entrada/autenticidade.ts, P3 de mensagem)
- Ambiente em texto: "A nota e de producao e a filial esta configurada para homologacao" (e "O XML nao traz o ambiente..." quando ausente).
- A recusa por destinatario (FORA_DO_INTERESSADO) vem antes da de ambiente quando o resto do XML esta integro; com outras invalidezes (ex.: assinatura) a invalidez continua primeiro.
- Testes (`dominio/entrada/entrada.test.ts`): regex do ambiente atualizada (mesma forca), caso de ambiente ausente e de precedencia adicionados. Rodados: entrada.test.ts + importacao-xml.test.ts = 18/18 passam (banco `..._t12c_teste`, apagado). Nota: `entrada.test.ts` ja tinha alteracoes de outra sessao (RECUSADO/prazos); nao foram tocadas.

## Nao rodado / limitacoes
Distribuicao do AN promovendo AUTORIZADA (F-4); caso b e c pela tela; revogacao (LCR) do certificado; suite completa do servidor e testes do backoffice; leitura por leitor de tela. Sem SEFAZ e sem cadeia ICP real (cadeia de teste).

## Encerramento
API, Vite e Chrome encerrados (nenhum processo `t12c` restante); bancos `restaurante_teste_entrada_t12c`, `_fiscal`, `restaurante_teste_entrada_t12c_teste` e `_fiscal` apagados pelo nome.
