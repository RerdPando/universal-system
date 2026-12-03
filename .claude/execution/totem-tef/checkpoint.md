# Checkpoint: TEF próprio no totem (etapas 1 e 2, servidor)

Estado: implementado e testado no servidor; sem commit; migração NÃO aplicada no banco de dev.

## Decisões
- O totem consome o módulo TEF por um provedor `TEF` do totem (`totem/pagamento/provedor-tef.ts`, implementa
  `ProvedorPagamentoTotem`) que chama `tefTransacao.iniciar` com o ponto do totem e o usuário técnico. Chave de
  idempotência = a da cobrança do totem (um só `venda_pagamento`). `provedorPara(..., tipoIntegracao)` escolhe TEF
  quando a forma tem `tipo_integracao='TEF'`; as demais seguem no simulado.
- Pareamento (opção escolhida): a retaguarda cria o ponto com `totem_id` (abre a janela de 15 min do código); nela o
  totem (fst_) chama `POST /totem/tef/parear` e recebe o ftf_ uma vez. Motivo: sem digitar código, o ponto é achado
  pelo totem do token (nunca por parâmetro), e reabrir exige novo código da retaguarda (`POST /tef/filiais/:f/pontos/:p/codigo`).
- Prazo: `EM_CURSO` (novo retorno de `cancelar`) prorroga cobrança (+2 min) e pedido (+3 min) sem encerrar nem cancelar a
  venda. Só o comando VENDA não entregue vence (`vencerNaoEntregues`) -> FALHOU -> pedido expira normal.
- Nada do provedor TEF roda dentro de `emTransacao` do totem (passo 2 de `criarCobranca` fora da transação).

## Arquivos
- Migração: `src/banco/migracoes/20261230_totem_tef.sql` + `.down.sql` (tef_ponto_captura.totem_id, índice único parcial
  por totem em uso; totem_cobranca.tef_transacao_id, FK + único parcial).
- TEF: `tef.repositorio.ts` (totem_id, pontoDoTotem/travarPontoDoTotem), `tef-ponto.servico.ts` (criar com totem_id, listar
  com `totem`, `parearDoTotem`), `tef.esquema.ts` (`totem_id`, `esquemaParearDoTotem`), `tef.controlador.ts` (valida totem
  da filial, ativo).
- Totem: `pagamento/provedor.ts` (EM_CURSO, validar, campos novos), `pagamento/provedor-tef.ts` (novo),
  `totem-cobranca.servico.ts`, `totem-cobranca.repositorio.ts`, `totem-pedido.servico.ts` (pagarNoCaixa 409 e
  encerrarNaoPago respeitam EM_CURSO), `totem.tipos.ts`, `totem-tef.rotas.ts` (novo), `totem-dispositivo.rotas.ts`.
- Teste: `totem/totem-tef.api.test.ts` (11 testes).

## Evidências (banco restaurante_teste_totem_tef)
- `totem-tef.api.test.ts`: 11/11 verdes (ponto criado/pareado, 409 sem ponto/não pareado, outra filial 404, aprovação ->
  FINALIZADO, recusa, desfazer idempotente, ENVIADA prorroga, CRIADA -> FALHOU + pedido EXPIRADO, mesma chave em paralelo).
- tsc: único erro é `src/_val_tmp/mig.ts` (outra frente).
- Regressão (totem.api, tef.api, tef.fluxo, tef.contrato, migracoes.test): ver relatório final.

## Caminho atual quando a finalização esgota as tentativas (ponto de extensão da etapa 4, não implementado)
Pago o cartão: `concluirPagamento` deixa o pedido PAGO e `finalizarPedido` tenta; falhando, `registrarFalhaFinalizacao`
agenda nova tentativa (espera crescente) e a rotina (`paraFinalizar`) repete até `TENTATIVAS_FINALIZACAO` (5). Esgotadas,
o pedido fica PAGO com `finalizacao_erro`, sem estorno do cartão (a TEF fica CONFIRMADA). Estorno automático = ponto de
extensão em `totem-rotina.ts` (após `paraFinalizar` esgotar) usando `tef.estornarNoPinPad`/registrarEstornoExterno.

## Fora do escopo (outra rodada)
Estorno após CONFIRMADA; gate do CNF/marcarImpresso (hoje o totem chama `/impresso`); finalização NA_FINALIZACAO do
SiTef; recuperação automática de DESCONHECIDA; aviso à retaguarda.

## Retaguarda (backoffice)
- `paginas/tef/PinPadsTef.tsx`: no "Cadastrar PIN Pad", select "Ponto de um totem" (totens ativos da filial sem ponto em uso, via `servicos/totem.listarTotens`); totem e terminal são exclusivos (escolher um limpa o outro); texto explica que o totem pareia sozinho ao abrir e o código vale 15 min; a lista mostra "Totem: nome"; erros `totem_id` 404/409 com mensagem clara; o diálogo do código muda a descrição para ponto de totem.
- `tipos/tef.ts` (`PontoTef.totem?`) e `servicos/tef.ts` (`DadosNovoPonto.totem_id`).
- Não verificado visualmente nem contra o servidor real.

## Kiosk (etapa 3): implementado; sem commit
Escopo: apps/restaurant/kiosk (+ src-tauri/capabilities). Servidor, backoffice e packages/nativo intocados.

Decisões
- Capability `foodsystem:tef` no kiosk; o crate já usa o plugin compartilhado (tef_* no schema gerado).
- TefProvider (raiz, dentro do DispositivoProvider): GET /totem/tef/ponto -> parear sozinho uma vez (token ftf_ vai ao
  cofre `agenteTef().guardarToken` ANTES de qualquer outra coisa) -> batimento /tef/agente/batimento -> abre o agente
  pelo provedor -> `rodarCiclo`. Telas da DLL (aoMensagem) em InteracaoTef (menu, sim/não, tecla, coleta numérica).
  Modos nativo / simulado (VITE_TEF_SIMULADO=1, agente simulado no servidor de testes) / nenhum.
- A config do totem e /totem/formas-pagamento NÃO dizem qual forma é TEF. Critério adotado: ponto cadastrado
  (`configurado`) + método CREDITO/DEBITO => POST /totem/tef/cobrancas; 409 TEF_FORMA_NAO_TEF => cai no caminho antigo.
- Cobrança só começa com o agente `pronto`; depois de iniciada, oscilação do agente não a interrompe.
- Vias: aprovada (tef.estado APROVADA/CONFIRMANDO/CONFIRMADA, !impresso) => imprime `viasParaImprimir` (regra do PDV) na
  impressora local => /impresso; sem vias => /impresso direto; falha de impressão => /desfazer. DESCONHECIDA => mensagem
  "não pague de novo", sem botão de nova cobrança.

Arquivos (novos): contextos/TefContexto.tsx, servicos/tef.ts, servicos/agenteTefLocal.ts, componentes/tef/InteracaoTef.tsx,
componentes/tef/Tef.css, componentes/impressao/ViasCartao.tsx, utils/tefCartao.ts.
Alterados: capabilities/default.json, contextos/Provedores.tsx, hooks/useCobranca.ts, paginas/CardPaymentScreen.tsx,
servicos/adaptadores/{tipos,index,demonstracao}.ts, servicos/paymentService.ts, tipos/totem.ts, i18n/index.ts, vite-env.d.ts.

Evidências: `npm run typecheck` (kiosk) sem erros; lógica pura utils/tefCartao.ts conferida por script avulso (7/7).
NÃO testado: PIN Pad real, agente nativo real, DLL, impressão real, pareamento contra servidor, roteiro no navegador.

## Etapa 1 do plano: contrato agnóstico de provedor (servidor); sem commit
- GET /totem/formas-pagamento: cada item {metodo, nome, tef, provedor}. tef = forma_pagamento_integracao.tipo_integracao='TEF'; provedor da forma TEF = tef_configuracao ativa da filial (PAYGO/ELGIN/SITEF, null sem ela); forma não TEF = provedorPara().codigo (SIMULADO); CAIXA = tef false, provedor null.
- GET /totem/tef/ponto: + provedor, marco_confirmacao (marcoDaConfiguracao, reutilizado), capacidades {cancelar,reimprimir,pinpad_status} (novo CAPACIDADES_TEF em tef.tipos.ts, todos true nos 3 provedores). Sem configuração ativa: os três null.
- Arquivos: server/src/modulos/tef/tef.tipos.ts, totem/totem-tef.rotas.ts, totem/totem-dispositivo.servico.ts, totem/totem-tef.api.test.ts (+3 testes).
- Evidências: tsc --noEmit do servidor sem erros; totem-tef.api.test.ts 14/14; totem.api.test.ts 33/33 (DB_NAME_TESTE=fs_teste_totem_tef_contrato, apagado pelo encerrarBanco). Migração 20261230 não aplicada.

## Etapa 2 do plano: kiosk agnóstico de provedor; sem commit
Escopo: apps/restaurant/kiosk/src (servidor intocado).
- `forma.tef` (servidor) substitui a heurística "ponto cadastrado + CRÉDITO/DÉBITO": forma TEF vai por /totem/tef/cobrancas, as demais pelo fluxo antigo; o fallback por 409 TEF_FORMA_NAO_TEF foi removido. PagamentoContexto guarda `forma` escolhida.
- `servicos/agenteTefLocal.ts`: tabela `AGENTE_POR_PROVEDOR` (provedor -> agente; novo provedor = uma linha), `suporteProvedorTef`, `registrarIndisponivelTef` (console.warn uma vez por motivo). Provedor null/desconhecido ou navegador sem agente: forma TEF some do menu (PaymentMethodScreen) e, se chegar à cobrança, vira "indisponível" com motivo; PIX e caixa intactos. Modo simulado (VITE_TEF_SIMULADO=1) aceita qualquer provedor não nulo.
- Marco: `TefContexto` expõe `provedor` e `marcoConfirmacao` (de /totem/tef/ponto). useCobranca: IMEDIATA (e marco null) = vias -> /impresso -> sucesso, falha de impressão desfaz; NA_FINALIZACAO = sucesso assim que o servidor dá PAGO e as vias foram tratadas, /impresso é só aviso, falha de impressão NÃO desfaz (só registra).
- Arquivos: tipos/totem.ts, servicos/{agenteTefLocal,paymentService}.ts, servicos/adaptadores/{tipos,demonstracao}.ts, contextos/{PagamentoContexto,TefContexto}.tsx, hooks/useCobranca.ts, paginas/PaymentMethodScreen.tsx.
- Evidência: `npm run typecheck` (kiosk) sem erros. NÃO rodado: roteiro no navegador, PIN Pad/agente real, impressão real; sem teste de lógica pura novo.
- Pendente: NA_FINALIZACAO não foi exercitado e as vias após a finalização saem ainda na tela do cartão (sem reimpressão posterior, sem aviso à loja); semantica de /impresso no servidor para esse marco não conferida; `capacidades` lidas mas não usadas; CardPaymentScreen ainda tem o ramo `metodo` CREDITO/DEBITO/VALE para o texto.

## Servidor: escolha do plano de crédito no totem (16/11/2026); sem commit, sem migração
- config `pagamentos[]` ganhou `planos_pagamento_ids?: number[]` (jsonb existente, sem migração); validado em conferirPagamentos (422 campo `pagamentos.N.planos_pagamento_ids`: repetido, padrão fora da lista, plano de outra forma); obterConfig devolve sempre a lista (ausente = [padrão]).
- GET /totem/formas-pagamento: por método `planos:[{id,nome,parcelas}]` (ordem de parcelas, só ativos) e `plano_padrao_id` (CAIXA: planos [] e null).
- POST /totem/pedidos/:id/cobrancas e /totem/tef/cobrancas: `plano_pagamento_id?`; fora da lista 422 campo `plano_pagamento_id`; mesma chave com outro plano explícito 409 (code IDEMPOTENCY_PLAN_CONFLICT).
- Arquivos: totem.tipos/esquema/servico, totem-dispositivo.servico, totem-cobranca.servico, testes totem.api e totem-tef.api.
- Evidências: tsc --noEmit ok; totem-tef.api.test 17/17; totem.api.test 34/34 (DBs fs_teste_totem_planos_*). Kiosk/backoffice pendentes.

## Escolha do plano de crédito: Kiosk e Retaguarda (16/11/2026); sem commit
Retaguarda
- `tipos/totem.ts`: `PagamentoTotem.planos_pagamento_ids?`; helpers `planosPermitidos`, `alternarPlanoPermitido` (padrão não sai), `definirPlanoPadrao`, `pagamentosParaEnvio` (sempre envia a lista, sem repetidos); `erroConfigTotem` recusa lista vazia/repetida/sem o padrão.
- `paginas/totens/ConfigTotem.tsx` (aba Pagamentos): por método com mais de 1 plano na forma, checkboxes dos planos permitidos + select "Plano padrão" (entre os marcados); erro 422 `pagamentos.N.planos_pagamento_ids` mostrado sob o campo (role=alert) e abre a aba.
- Teste: `tipos/totem.test.ts` (+2). `npx tsx --test src/tipos/totem.test.ts` 5/5; `npm run typecheck` ok.
Kiosk
- `tipos/totem.ts` (FormaTotem.planos/plano_padrao_id), `PagamentoContexto` (`planoId`, `definirPlano`; zerado ao escolher método e no limpar), `paymentService` + adaptadores (`plano_pagamento_id` só quando há plano explícito).
- Tela: `componentes/kiosk/EscolhaPlano.tsx`, renderizada por `CardPaymentScreen` enquanto `aguardandoPlano` (forma com planos.length > 1 e planoId nulo). Um plano só: fluxo igual ao anterior (sem plano_pagamento_id).
- `hooks/useCobranca.ts` (mínimo): `aguardandoPlano` entra no `pronto` e é retornado; planoId vai em criarCobranca/criarCobrancaTef; 409 IDEMPOTENCY_PLAN_CONFLICT gera nova tentativa (nova chave); `tentarDeNovo` zera o plano quando há mais de um. Lógica TEF/vias/desfazer intacta.
- i18n pt/en/es: `card.planTitle`, `card.planHint` (o rótulo do botão é o nome do plano do servidor; sem valor de parcela).
- Evidência: `npm run typecheck` (kiosk) ok. NÃO rodado: roteiro no navegador/Tauri, servidor real.

## Servidor: vias do cartão pela fila de impressão da loja (16/11/2026); sem commit, sem migração
Motivo: o driver da Elgin i9 derruba o spooler no WebView2; as vias do TEF saem em ESC/POS direto pela fila da loja (como comprovante/DANFE do destino LOJA).
- POST /totem/tef/cobrancas/:publicId/vias/impressao, corpo {requestId: uuid} -> 201 {jobs:[TrabalhoApi]}; um trabalho COMPROVANTE por via (viasParaImprimir = regra do kiosk/PDV), chave `totem-tef:<cobranca>:<via>:<requestId>`, venda da cobrança, prioridade 5, expira em 5 min, impressora = tela.impressora.impressoraId. Repetir o requestId devolve os mesmos trabalhos.
- GET .../vias/impressao/:trabalhoId?wait=N (N cap 20 s) -> TrabalhoApi.
- Erros: 409 PRINTER_NOT_STORE (destino LOCAL), 409 TEF_NOT_AWAITING_RECEIPT (transação não APROVADA), 409 TEF_NO_RECEIPT, 409 TEF_FORMA_NAO_TEF, 409 PRINTER_DISABLED; 404 cobrança de outro totem / trabalho de outra cobrança (PRINT_JOB_NOT_FOUND); 400/422 requestId inválido.
- Regra de confirmação intacta: kiosk chama /impresso só após todas 'printed'; failed/uncertain/expired => kiosk decide (desfaz).
- Evidências: tsc --noEmit ok; totem-tef.api.test 21/21 (DB_NAME_TESTE=fs_teste_totem_vias, apagado pelo encerrarBanco). PostgreSQL caiu por memória no 1º run; esperei a recuperação.
- Arquivos: totem-tef-vias.servico.ts (novo), totem-tef.rotas.ts, totem.esquema.ts (esquemaImprimirViasTef), totem-tef.api.test.ts (+4 testes). impressao-pdv.servico.ts não tocado.

## Kiosk: vias do cartão pela fila da loja (16/11/2026); sem commit
- Destino `config.impressora.destino === 'LOJA'`: `ViasCartao` não renderiza a página nem chama imprimirPagina; chama `imprimirViasCartaoNaLoja(cobrancaId, requestId)` (requestId por montagem, useRef) e `aoTerminar('impresso'|'falhou')`. LOCAL: igual a antes.
- `servicos/impressaoNaLoja.ts`: acompanhamento extraído (`acompanhar`, mesmo padrão: 3 tentativas de POST, GET ?wait=20 por job, teto 60 s); `piorDesfecho` e `desfechoDe` exportados. impresso só se TODAS as vias printed; failed/cancelled/expired => falhou; uncertain/sem resposta => falhou + console.warn (useCobranca desfaz como hoje).
- Adaptadores: `tefImprimirVias`, `tefSituacaoVia` (HTTP + demonstração com jobs vazio). `CardPaymentScreen` passa `cobrancaId`. useCobranca e ComprovanteAutomatico intocados.
- Evidências: `npm run typecheck` ok; `npx tsx --test src/servicos/impressaoNaLoja.test.ts` 1/1. NÃO rodado: roteiro no navegador/Tauri, servidor real, impressora real. Pendente: se vias vazias na demonstração (jobs []) o resultado é 'falhou' (demonstração não tem TEF).

## Compatibilidade de todos os TEFs + NFC-e no totem (plano de 16/11/2026)
Plano aprovado: `C:\Users\Usuario\.claude\plans\precisamos-realizar-o-teste-lively-llama.md` (fases 0–7).
Decisões do usuário: tela de manutenção no totem (código de uso único da retaguarda, 15 min); provedor SIMULADO só com
liberação explícita (o PIX do totem some em produção até haver PSP); laboratório nos 4 modos instalados (Elgin passiva,
Elgin ativa, SiTef DLL no SiTDemo, PDVSiTef); PayGo só nos testes automáticos (não instalado, sem C:\PAYGO).
Regra única: cartão confirmado depois das vias; cozinha e finalização só com o cartão confirmado (o SiTef DLL dispara o
CONFIRMAR pelo /impresso).

### Fase 0 (16/11, só leitura): feita
- Disco C: 20,5 GB livres. Memória: 2,1 GB livres de 15,7 (builds com a trava de memória, um Vite por vez).
- Portas ouvindo de 3000 a 5700: 3000 (API do dev), 3309 (PostgreSQL), 5040, 5199 (Vite do kiosk de outra rodada,
  não iniciado por esta sessão: não encerrar). Livres para a frente: escolher na hora.
- Gerenciadores abertos: E1_TEFPay_Passivo e PDVSiTef. Instalados: C:\Cliente, C:\ELGIN\TEF, C:\tef_dial,
  C:\PDVCliSiTef, C:\TEF SITEF\CliSiTef64, C:\SiTef\APLIC.WIN, C:\CliSiTef.
- **Spooler do Windows PARADO** (StartType automático): nenhuma fila do Windows responde. Filas registradas:
  "ELGIN i9 FULL 2(USB)", "ELGIN i9(USB),2", "ELGIN L42PRO FULL" (etiquetas, não mexer), "EPSON TM-T20 Receipt".
  Device Hub não instalado nem rodando. Antes da Fase 6 o usuário precisa iniciar o spooler como administrador (a
  sessão não tem admin) e conferir a i9; as Fases 1–5 não dependem de impressão física.
- Próximo número de migração livre hoje: 20270104 (conferir de novo na hora; outras frentes criam migrações).

### Próximo passo
Fase 1 (servidor) pelo backend-sonnet, com a sessão principal em Sonnet/médio (aviso de troca dado em 16/11).

### Fase 1 (servidor) feita em 16/11 (backend-sonnet); sem commit, migração 20270105 NÃO aplicada no dev
- CONFIRMAR no /impresso: `tef.marcarImpresso(..., { confirmarNoCupom: true })` -> `confirmarNaFinalizacao` em transação própria do TEF (aviso ao agente depois do commit). PDV não passa a opção (SiTef do PDV segue na finalização).
- Cobrança TEF: `tef.marco_confirmacao` da transação; etapa nova CONFIRMANDO; só CONFIRMADA paga; confirmação DESFEITA/INEXISTENTE -> CANCELADO (venda aberta); vencida sem /impresso (SiTef DLL) -> DESFAZER + EXPIRADO; /desfazer em CONFIRMANDO = 409 CHARGE_IN_PROGRESS.
- /totem/tef/ponto: `pendencia`; 409 TEF_PENDENCIA; simulado só com TOTEM_SIMULADO_LIBERADO=1 (ou TOTEM_PROVEDOR=SIMULADO) -> 409 TOTEM_FORMA_SEM_PROVEDOR e formas omitidas em /formas-pagamento e /config; `avisos[]` na config da retaguarda (TOTEM_FORMA_SEM_PROVEDOR, TEF_SEM_CREDENCIADORA).
- Manutenção: POST /admin/stores/:s/totems/:id/maintenance-code ({codigo_manutencao NNNN-NNNN, 15 min}); POST /totem/manutencao/entrar ({codigo} -> token fsm_, 10 min); GET /sessao e POST /sair com X-Totem-Manutencao (403 MAINTENANCE_SESSION_INVALID); 403 INVALID_MAINTENANCE_CODE; 5 erros invalidam.
- finalizarPedido: 409 'tef' confirmando não conta tentativa (retry 5 s, varredura de 30 s).
- Evidências (DB fs_teste_totem_tef_compat*): tsc ok; totem-tef.api 39/39; totem-nfce.api 9/9 (card nos 5 modos); totem.api 34/34; migracoes 23/23; tef.fluxo/sitef/sitef-troca/elgin/contrato 70/70. NÃO rodado: tef.remoto*.
- PayGo sem credenciadora: nota fica ERRO (pendência de configuração), comprovante responde 200.

### Fase 2 parte 1 (kiosk) feita em 16/11 (frontend-sonnet); sem commit
- TefContexto: reabre o agente com espera 5/10/20/40/60 s; `interacaoAtual(aoMensagem)` com PIN Pad em operação (SiTef DLL/Elgin ativa); expõe pendencia/ponto/configuracao/homologacao/sitefLocal/elginLocal/reconectar/erroAgente; `configAgente` em utils/tefAbertura.ts. Cartão sai do menu com pendencia=true.
- useCobranca/CardPaymentScreen: caminho único vias -> /impresso -> espera PAGO; estado CONFIRMING_CARD; falha de impressão -> /desfazer (409 CHARGE_IN_PROGRESS = incerto, "não pague de novo"); `tef.marco_confirmacao` só no tipo (nenhuma lógica o usa).
- ComprovanteAutomatico: até 60 s no 409 finalizacao (utils/finalizacao.ts), "Emitindo a nota fiscal…".
- Manutenção: canto 110 px embaixo à esquerda da tela inicial, 5 s de toque, código -> /totem/manutencao/entrar; campos de texto (sem seletor de arquivo, como o PDV); token TLS nunca exibido.
- Agentes simulados: alias @tef-simulado só em `serve` com VITE_TEF_SIMULADO=sitef|elgin; no build vira vazio (bundle conferido sem os falsos).
- Evidências: typecheck ok; `npm test` kiosk 26/26. NÃO visto: tela renderizada, Tauri, hardware, API real.

### Fase 2 parte 2 feita em 16/11 (frontend-sonnet); sem commit
- Kiosk InteracaoTef: aviso de cancelamento pedido/recusado (CANCELAMENTO_RECUSADO chega à tela; QR/rodapé seguem ignorados, qr_no_pdv=false); Elgin ativa limpa mensagens na pergunta nova; coleta vazia com mínimo 0, sem limite com máximo 0, `monetario` em centavos com vírgula, teclado ABC/123; Voltar só no SiTef; visor do cliente (ou do operador). Regras em utils/tefInteracao.ts.
- Diferença consciente do PDV: coleta vazia com máx 0 é aceita no totem (envio por botão).
- Retaguarda: item "Código de manutenção" no menu do totem (diálogo, só em estado React); avisos[] na aba Pagamentos; PUT sem `avisos` (configParaEnvio).
- Evidências: kiosk typecheck ok, `npm test` 36/36; backoffice typecheck ok, totem.test.ts 7/7. NÃO visto: telas renderizadas, hardware, API real.
### Revisão Opus da Fase 1 (16/11): sem defeito grave; M1 (CONFIRMANDO sem prazo), M2 (vencimento desfaz APROVADA com vias saindo) e B1–B9, B11 em correção pelo backend-sonnet. B10: o kiosk decide pelo tef.estado, não pela etapa (conferir no roteiro). B12 (aprovação sem confirmação vira PAGO antes das vias; vias recusam 409) fora do escopo, a conferir.

### Correções da revisão Opus (16/11, backend-sonnet); sem commit
- M2: vencimento com APROVADA sem impresso_em e aprovado_em < 90 s prorroga (só no prazo; /desfazer do cliente continua desfazendo). M1: CONFIRMANDO com impresso_em > 3 min e CONFIRMAR não entregue -> desfaz (EXPIRADO) e entra em Problemas; entregue ao agente = EM_CURSO. B2: `confirmarTransacaoNoCupom` (tef-venda) confirma só a transação da cobrança, evento IMPRESSO. B1,B3–B9,B11 aplicados (B11: CONFIRMAR CONCLUIDO com DESFEITA tratado como INEXISTENTE — contrato dos agentes a confirmar). B6 defesa extra (recusar simulado com NFC-e em produção) e B12 não feitos.
- Evidências: tsc ok; totem-tef.api 45/45; totem.api 34/34; totem-nfce.api 9/9; migracoes 23/23; tef.fluxo/sitef/sitef-troca/elgin/contrato 70/70; tef.remoto* 25/25; tef.api 4/4. B1 e B3 sem teste dedicado.

### Fase 3 (build do totem) feita em 16/11 pela sessão principal; sem commit
- `infra/scripts/build/nativo.mjs`: `APPS_COM_CLISITEF = ['pdv','kiosk']` (a CliSiTef vai no instalador do totem pela mesma FOODSYSTEM_CLISITEF, pasta `clisitef` ao lado do exe, que o plugin já procura em `localizar_clisitef`); `clisitef.mjs`: `prepararClisitef`/`limparCopia` com parâmetro `app` (padrão 'pdv', comportamento do PDV intacto; cópia de trabalho em build/pacote/<app>).
- Evidência: `node --test infra/scripts/build/clisitef.test.mjs` 8/8; `node --check nativo.mjs` ok. NÃO compilado: instalador do totem (laboratório usa tauri dev); fica não validado.

### Fase 5 (teste escrito) em 16/11 (fiscal-sonnet); sem commit; NADA transmitido à SEFAZ
- Novo `src/modulos/fiscal/pagamento-totem.homologacao.test.ts` (5 modos: PayGo, Elgin passiva, Elgin ativa, SiTef DLL, PDVSiTef; fluxo real do totem: pedido -> cobrança TEF -> agente simulado -> /impresso -> CONFIRMAR -> PAGO/FINALIZADO -> POST /totem/fiscal/pedidos/:id/nfce -> detPag/card), `src/testes/chamada-totem.ts` (fetch isolado: o meta-teste proíbe fetch nos *.homologacao.test.ts), `classe-de-teste.ts` (FISCAL_HOMOLOGACAO_PAGAMENTO_TOTEM) e `classe-de-teste.test.ts` (12 -> 13).
- Rodada real exige autorização do usuário: FISCAL_HOMOLOGACAO=1, FISCAL_HOMOLOGACAO_PAGAMENTO_TOTEM=AUTORIZADO-<código>, FISCAL_HOMOLOGACAO_MAX_TRANSMISSOES=6 (teto do arquivo); evidência em src/testes/dados/homologacao/homologacao-pagamento-totem-go.md (ainda não existe).
- Evidências: tsc ok; arquivo pulado sem as variáveis; com classe-de-teste, rodadas-homologacao e evidencia-homologacao: 38 testes, 0 falhas. Ensaio com cliente que lança erro: 5 modos passam até FINALIZADO e a NFC-e é gerada/assinada/validada até o envio. Autorização real pela SEFAZ-GO NÃO validada.
- Risco: SEFAZ lenta/recusa na T1 pode derrubar as seguintes em contingência; teto 6 = 5 autorizações + WSDL.

### Fase 4 — roteiro no navegador (4 provedores falsos) — 17/11/2026
- Casos 1–11 passaram nos 4 provedores (PayGo, SiTef DLL, PDVSiTef, Elgin ativa), exceto os defeitos abaixo. Aprovação→NFC-e: 2,6 a 4,0 s (meta 15 s folgada); SEFAZ e agentes simulados; sem kiosk consultando a finalização fica para a varredura de 30 s (não medido).
- Defeito A (corrigido): impasse de travas (ER_LOCK_DEADLOCK) no passo 3 de `criar` em totem-cobranca.servico.ts (venda→cobrança→FK tef_transacao contra transação→venda do relato do agente). Correção: `comRepeticaoEmImpasse` refaz a transação (4 tentativas). tsc limpo; totem-tef.api.test.ts 45/45. Não houve teste de concorrência dedicado.
- Defeito B (aberto, decisão): Elgin ativa recarregada no meio da pergunta da DLL fica DESCONHECIDA/PROCESSANDO; cartão sai do menu (seguro), loja resolve no monitor. Está na área "fora do escopo" (PendenciasTef).
- Anomalia não reproduzida: PDVSiTef caso 4, 1 de 4 execuções (cobrança CANCELADO com transação APROVADA).
- Cosmético: motivo "O operador cancelou" quando o cliente cancela no Elgin.
- Não validado: hardware, impressão física, SEFAZ real, Tauri, Elgin passiva.

### Fase 5 — rodada real na SEFAZ-GO (homologação, tpAmb 2) — 17/11/2026
- Autorizada pelo usuário; rodada AUTORIZADO-TOTEM1, teto 6. T1–T5 (PayGo, Elgin passiva, Elgin ativa, SiTef DLL, PDVSiTef): 5/5 NFC-e AUTORIZADAS, `card` com tpIntegra 1, CNPJ, tBand e cAut conferidos. Banco `fs_teste_totem_hom_rodada` (conferir remoção). Arquivo de evidência homologacao-pagamento-totem-go.md: ver se o teste o gravou.

### Fase 6 — laboratório com hardware (23/11/2026, Opus; em curso)
- Ambiente: API de laboratório `scratchpad/lab-totem-tef/servir.mts` (banco fs_teste_lab_totem_tef, portas 3621/3622, SEFAZ-GO homologação com contador; FISCAL_STATUS_NORMAL_MS=86400000 para o monitor de contingência não gastar o teto), Vite 5199 (vite.lab.mjs), kiosk `build/cargo/debug/foodsystem-kiosk.exe` (TAURI_CONFIG devUrl 5199; build pelo PowerShell, `RUST_MIN_STACK=67108864` — o rustc estourou a pilha no crate do kiosk). Build Tools 2022 reinstalado pelo winget (tinha sido removido em 21/11). Impressora LOCAL "ELGIN i9 FULL 2(USB)".
- Rodadas SEFAZ autorizadas: LAB1 (12, usadas 11) e LAB2 (5).
- Elgin passiva: crédito ×2 e débito ×4 com NFC-e AUTORIZADA (card: CNPJ 90400888000142, tBand 02, cAut); cancelar no PIN Pad OK (CANCELADA 78); desfazer provado no e1.log (NCN, ConfirmarOperacaoTEF <== seq, 0; Sucesso). Recusa não simulável na homologação.
- Correção: débito da Elgin passiva sem 018-000 perguntava "à vista/pré-datado" → `tef-elgin/src/passivo.rs` manda 018-000=1 sempre no débito (44 testes OK; confirmado no PIN Pad).
- Falta de papel: o desfazer das 11:11 foi pelo Spooler parado (driver DrvRender_x64_ELGIN.dll 0.3.9600, divisão por zero, 3 quedas 10:54–10:55), não pelo papel: detecção de falta de papel AINDA NÃO validada.
- PDVSiTef: 501-001 (transações habilitadas) no pedido tirou o menu crédito/débito (`tef-sitef/src/troca.rs`, 58 testes OK; vale também no PDV), mas o parcelamento continua perguntado (nem `[Restricoes] ParametrosAdicionais` do PDVCliSiTef.ini resolveu; ini restaurado ao original). DECISÃO DO USUÁRIO: no totem o SiTef só pela DLL; PDVSiTef bloqueado no totem (modo_suportado no /ponto, 409 TEF_MODO_NAO_SUPORTADO_NO_TOTEM, aviso na config, forma some do menu; PDV inalterado). Feito por subagente: tsc limpo, totem-tef 48/48, kiosk 37/37, retaguarda 7/7. Crédito PDVSiTef com NFC-e 195543418 AUTORIZADA antes do bloqueio.
- DEFEITO FISCAL anterior achado: com totem.emite_nfce=false a varredura emitia a NFC-e pelo VENDA_FINALIZADA. DECISÃO DO USUÁRIO (a): não emitir. Feito por subagente: inbox fiscal DISPENSADO (migração FISCAL 20270110_fiscal_inbox_dispensado + .down, registrada no migracoes.test.ts), flag lido ao processar, emissão manual (POST /fiscal/nfce/vendas/:id/emitir) continua; teste novo fiscal/api/totem-sem-nfce.api.test.ts; 96/96 + 67/67. Banco fiscal do dev NÃO migrado. Backoffice sem rótulo para DISPENSADO (listas o excluem).
- Pendentes da Fase 6: Elgin ativa (manutenção + crédito), SiTef pela DLL (aceitar sem assinatura + crédito), falta de papel real; motivo "O cliente desistiu do pagamento" gravado quando a falha foi de impressão (cosmético).

### Fase 6 — continuação (23–24/11/2026) e encerramento do laboratório
- Elgin ativa (E1_Tef.dll), rodada LAB3 (teto 4, usadas 2: STATUS 1 + AUTORIZACAO 1):
  - Causa da falha anterior: PDVSiTef/E1_TEFPay_Passivo seguravam o PIN Pad (Gertec COM7) → "PIN-Pad: Esgotado o Tempo de Resposta"; e o agente classificava as telas de setup ("Atualizando tabelas…") como cartão lido → DESCONHECIDA. Correção em `tef-elgin/src/ativo/laco.rs` (`preparacao_antes_do_cartao`) + 2 testes em `ativo/testes.rs` (46 ok, 1 ignorado; não conferido que o teste novo falhava antes).
  - "Cartão indisponível" no laboratório: janela de pareamento do ponto TEF (15 min) vencida antes de o totem ser ativado → 409 no POST /totem/tef/parear. Reaberta (= "Parear de novo" na retaguarda). Comportamento do produto, não defeito.
  - Sem passar o cartão: transação CANCELADA (código 9, "Ninguém passou o cartão no prazo"), cobrança CANCELADO, "Tentar de novo"/"Pagar de outra forma" na tela (usuário).
  - Débito R$ 10,00: CONFIRMADA (NSU 233042, aut 699126, MASTERCARD DEB), pedido FINALIZADO, venda FINALIZADA, NFC-e 195556485 AUTORIZADA com pagamento tPag 04/TEF/CNPJ 90400888000142/tBand 02/cAut 699126; vias e DANFE impressos (usuário).
- SiTef pela DLL (CliSiTef + SiTDemo): PULADO por decisão do usuário (24/11). Fica validado só no roteiro com o agente falso e na Fase 5 (homologação automática).
- Falta de papel real: NÃO validada (o teste de 23/11 foi invalidado pelo Spooler parado).
- Cobrança DESCONHECIDA no kiosk (decisão do usuário 24/11): título "Ocorreu um problema com o pagamento no cartão", orientação para chamar um atendente e, quando houver, "Mensagem da maquininha: <tef.mensagem ou motivo>" (`utils/tefCartao.ts` `motivoDesconhecido`, `paginas/CardPaymentScreen.tsx`, `i18n/index.ts` pt/en/es, `estilos/kiosk.css` `.estado__motivo`). Sem botões de propósito (não cobrar duas vezes); a tela segue sozinha quando a loja resolve no monitor. Kiosk typecheck ok, `npm test` 38/38. Não visto no hardware.
- Banco fiscal do dev: `20270110_fiscal_inbox_dispensado` JÁ aplicada (23/11 18:08 UTC = 15:08 local, auto-migrar do servidor); conferido coluna `motivo` e `ck_fiscal_inbox_situacao_enum`/`ck_fiscal_inbox_dispensado` em `restaurante_fiscal`; nada pendente no Core nem no fiscal.
- Pendências: rótulo DISPENSADO na retaguarda; driver Elgin DrvRender_x64_ELGIN.dll 0.3.9600 derruba o Spooler; 501-001 do PDVSiTef vale também no PDV; motivo cosmético "O cliente desistiu do pagamento" na falha de impressão; defeito B da Fase 4 (Elgin ativa recarregada) fora do escopo; instalador do totem com a CliSiTef não compilado; PayGo sem hardware.
- Laboratório encerrado em 24/11: API, Vite e kiosk parados; bancos fs_teste_lab_totem_tef e fs_teste_lab_totem_tef_fiscal apagados (nome exato). Scripts e evidencias.md no scratchpad (lab-totem-tef/), que pode ser limpo.
- Sem commit.

### Pendências da Fase 6 resolvidas (24–25/11/2026); sem commit
- **Motivo da falha de impressão** (backend-sonnet): `POST /totem/tef/cobrancas/:id/desfazer` aceita `{ motivo: 'FALHA_IMPRESSAO' }` (enum zod); cobrança e evento DESFEITA_PELO_OPERADOR gravam "As vias do cartão não foram impressas: o pagamento foi desfeito"; sem corpo segue "O cliente desistiu do pagamento". Arquivos: totem-tef.rotas.ts, totem-cobranca.servico.ts, pagamento/provedor.ts (`opcoes.falhaImpressao`), pagamento/provedor-tef.ts; kiosk useCobranca.ts, paymentService.ts, adaptadores/tipos.ts e index.ts. totem-tef.api 50/50, kiosk 38/38, tsc ok.
- **DISPENSADO na retaguarda** (frontend-sonnet): tipo/rótulo "Dispensada"/tom neutro (`backoffice/src/tipos/fiscal.ts`, `TOM_SITUACAO_EVENTO_INBOX`), `fiscal.controlador.ts` devolve `reprocessados.dispensados` (com motivo) fora de `pendentes`, toast em VisaoGeralFiscal.tsx; teste novo em totem-sem-nfce.api.test.ts (6/6), fiscal.api 5/5. Nenhuma tela mostra o inbox de uma venda isolada (só o toast do "Processar vendas").
- **Detecção real de falta de papel** (backend-sonnet): ACHADO: "impresso" era só o trabalho aceito pelo spooler (WebView2 SUCCEEDED no LOCAL; Device Hub marca printed ao entregar ao spooler no LOJA). Plugin `imprimir_pagina` ganhou `conferir_papel` (padrão false; PDV inalterado): antes, GetPrinterW nível 6 (PAPER_OUT/JAM/PROBLEM -> sem_papel; DOOR_OPEN/OFFLINE/ERROR/NOT_AVAILABLE/USER_INTERVENTION -> indisponivel); depois do Print, acompanha os trabalhos novos da fila (EnumJobsW, 300 ms, prazo 30 s; erro/papel/prazo -> SetJob DELETE e falha; concluído -> relê a impressora em 1 s: problema = incerto). Funções puras com 8 testes Rust. `packages/nativo/src/impressao.ts` (`conferirPapel`, ResultadoImpressao + sem_papel/incerto), kiosk ViasCartao.tsx passa `conferirPapel: true`. Kiosk e PDV typecheck ok.
- **Laboratório 25/11 com a Epson TM-T20 (ESDPRT001), rodada LAB4 (teto 3, usadas 2):** sem papel: aprovada -> desfeita em 0,3 s sem imprimir, e1.log "Transacao desfeita com sucesso", fila vazia, sem nota; com papel: vias impressas (+3,2 s), CONFIRMADA, NFC-e 195707356 AUTORIZADA com card. NÃO testado: papel acabando no meio da impressão (o caminho do acompanhamento só foi exercitado no caso feliz); `incerto` chega ao hook como falhou (desfaz); DANFE (ComprovanteAutomatico) sem conferência; destino LOJA (Device Hub) ainda marca printed no spooler.
- **Queda do Spooler (Elgin i9):** 20 quedas desde 16/11, sempre DrvRender_x64_ELGIN.dll 0.3.9600.17336 offset 0x16f51 (0xc0000094 divisão por zero, depois 0xc000041d) DENTRO do spoolsv.exe (driver v3 sem isolamento, PrinterDriverAttributes 0); o trabalho volta a derrubar o spooler ao reiniciar até o Windows apagá-lo (evento 350 "arquivo no spool corrompido"). Só os trabalhos de página (WebView2/System.Drawing) passam pelo DrvRender; RAW não. A fila "ELGIN i9 FULL 2(USB)" aponta para "Cloud TCP/IP Port" 192.168.1.14:9100. Driver 1.8.2.0 (12/2024).
- 25/11: o usuário decidiu pular o resto (papel acabando no meio, LOJA, DANFE) e não tratar a queda do driver Elgin agora (opções: isolar o driver, driver novo, vias em RAW). Plano encerrado.
