# totem-config: backend (16/11/2026)
Estado: backend concluído, sem commit, migração NÃO aplicada no dev.
Arquivos (apps/restaurant/server/src): banco/migracoes/20261229_totem_nfce_impressora_pagamento(.down).sql;
modulos/totem/{totem.tipos,totem.esquema,totem.repositorio,totem.servico,totem-dispositivo.servico,
totem-dispositivo.controlador,totem-dispositivo.rotas,totem-comprovante.servico,totem-pedido.servico,
totem-cobranca.servico,totem.api.test}.ts; modulos/fiscal/integracoes/core-totem.ts;
modulos/fiscal/api/{totem.controlador,totem-nfce.api.test}.ts.
Evidência: DB_NAME_TESTE=restaurante_teste_totem_config npx tsx --test --test-concurrency=1 totem.api.test.ts totem-nfce.api.test.ts
=> 36 pass / 0 fail. npx tsc --noEmit: sem erro nos arquivos tocados (único erro: src/_val_tmp/mig.ts, de outra sessão).
Não rodado: suíte completa, migração .down, impressão física/Device Hub.
Pendente: banco de teste restaurante_teste_totem_config ainda existe (apagar quando quiser).

## Roteiro manual no navegador (16/11/2026)
Resultado: 16/16 verificações PASSOU (backoffice 1,1b,2a-2d,3a-3d,4; kiosk 5a-c,6a-c,7,8,9a-b), 0 defeitos de produto.
API em banco isolado restaurante_teste_totem_roteiro (+_fiscal, apagados), Vite próprio (5411 backoffice, 5412 kiosk), playwright-core+Chrome.
Scripts: scratchpad roteiro-totem-config/ (ambiente.mts, bo.mjs, kiosk.mjs). Não provado: impressão física/Device Hub (trabalho fica pending, sem agente), NFC-e real (filial sem NFC-e configurada), PSP/TEF reais.
