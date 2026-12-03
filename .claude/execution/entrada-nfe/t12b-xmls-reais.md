# T12b - XMLs reais em ambiente isolado (15/11/2026)

Ambiente: bancos `restaurante_teste_entrada_t12b` (+ `_fiscal`), criados do modelo com as migrations do repositório SÓ neles; AN simulado; filial de teste CNPJ de fixture (`11222333000181`). Sem API HTTP, sem Vite, sem Chrome: o upload foi exercido direto no serviço `importarXml` (o mesmo que o controlador `POST /fiscal/entrada/importacoes` chama; o controlador só mapeia ACEITA=201, REPETIDA=200, DIVERGENTE=409, RECUSADA=422). A tela e o HTTP NÃO foram executados nesta rodada. Nada foi à SEFAZ; nada foi gravado em dev/prod. Bancos apagados pelo nome ao final ("apagado" nos dois). Script: `t12b-roteiro/t12b.cjs`, saída bruta (redigida): `t12b-roteiro/t12b.out`, limpeza: `t12b-roteiro/limpar.cjs`.

Material: 249 XMLs (248 NFC-e modelo 65, 1 NF-e modelo 55, tpAmb=1, cStat 100); cadeia: 186 `.crt`.

## Item 1 - cadeia ICP-Brasil
`pacote-oficial.servico.importar` tipo `CADEIA_CERTIFICADORA`: 186 arquivos enviados, 186 aceitos, 0 recusados (cada um validado antes com `certificadosDoArquivo`), 186 certificados X.509 na cadeia ativa. Passou.

## Item 2 - assinatura da NF-e real
- Assinatura XML: válida. Protocolo cStat 100, digVal do protocolo = DigestValue da assinatura (nenhum desses motivos aparece), CNPJ do certificado com a mesma raiz do emitente, certificado válido na data de emissão (20/10/2026; vigência do certificado até 02/01/2027).
- Cadeia: ANTES de importar a cadeia real, recusa com "O certificado da assinatura não é da cadeia ICP-Brasil importada (emissor AC SOLUTI Multipla v5 não está na cadeia)". DEPOIS: `conferirCadeiaIcp` = válido. A AC emissora (AC SOLUTI Multipla v5) ESTÁ no zip, então o motivo de falha esperado (cadeia do emitente ausente) não ocorre. Conclusão: o sistema reconhece a assinatura e a cadeia como válidas.
- Prova indireta de "tudo válido menos o interessado": com a filial em ambiente 1 o único motivo restante é `FORA_DO_INTERESSADO` (a avaliação só chega nele se não houver nenhum motivo de invalidez). Não foi rodado o caso VERIFICADA (exigiria filial = destinatário).
- Revogação (LCR) do certificado do emitente não é conferida pelo sistema (documentado em `autenticidade.ts`); não testada.

## Item 3 - upload (8 arquivos: a NF-e, 5 NFC-e de out/2026 + 2 de nov/2026; cada filial-ambiente), NÃO houve nenhum aceito
| Arquivo | Filial em homologação (2) | Filial em produção (1) |
|---|---|---|
| NF-e 55 (tpAmb 1, destinatário PF) | RECUSADA: "O XML é do ambiente 1, e a filial está no 2" | RECUSADA: "A filial não é destinatária, transportadora nem autorizada no XML" |
| 7 NFC-e 65 | RECUSADA: "Só a NF-e modelo 55 é importada (o arquivo é modelo 65): a NFC-e não entra como entrada fiscal" | idem |
Amostra de NFC-e: 5 de outubro (3 primeiras + a última) e de novembro (2 + a última) = 7 arquivos distintos. As 248 NFC-e têm o mesmo caminho de código (a checagem do modelo vem antes da autenticidade), então o resultado é igual para todas; só 7 foram enviadas, não as 248.
Qualidade das mensagens: a do modelo 65 e a do destinatário são claras. A do ambiente usa o número ("ambiente 1 / filial no 2") em vez de "produção / homologação" (P3, ver A-1). Quando a nota é de produção e a filial está em homologação, a recusa por ambiente aparece ANTES da recusa por destinatário, então o usuário só descobre que a nota nem é dele depois de ajustar o ambiente. A recusa grava hash e motivo, sem o XML (nenhum dado pessoal fica guardado); não houve crash nem aceitação indevida.

## Item 4 - teste positivo
Não criada filial (o destinatário é CPF). Um teste positivo exige uma NF-e modelo 55 `nfeProc` autorizada, assinatura ICP-Brasil válida, em que o destinatário (`dest/CNPJ`), o transportador ou um `autXML` seja o CNPJ da filial de teste, e o ambiente (tpAmb) combine com o da filial (1 = produção; a filial de teste precisa ser posta em produção no banco isolado). Pedir ao usuário: 3 XMLs de COMPRA recebidos pela empresa dele (NF-e 55 de fornecedores, emitidas contra o CNPJ da empresa, com protocolo - pasta de "entradas" do contador ou da distribuição DF-e), de preferência: um com itens de unidade diferente da venda, um com lote/rastro, um de fornecedor com mais de um item. Informar só o CNPJ do estabelecimento destinatário (não precisa mandar CPF).

## Achados
- A-1 (P3, mensagem): "O XML é do ambiente 1, e a filial está no 2" - melhor "A nota é de produção e a filial está configurada para homologação". Em `dominio/entrada/autenticidade.ts` (linha do `ambienteDoXml`). Não alterado: arquivo de outra frente de autenticidade e sem pedido; é só texto, mas um teste (`autenticidade*.test.ts`) pode casar com ele.
- A-2 (P3, ordem das recusas): o ambiente é avaliado junto com o resto; o papel da filial só aparece quando tudo mais está certo. Comportamento intencional (avaliarAutenticidade); só registrado.
- Nenhum defeito de crash, aceitação indevida ou mensagem enganosa. Nenhum código alterado.
- Observação: as 248 NFC-e do usuário são vendas da empresa dele (emitente = a própria empresa); NFC-e nunca entra como entrada fiscal por desenho (ADR 0066). Não é "defeito".

## Não rodado
Upload pelo HTTP/tela; manifestação/AN simulado; caso VERIFICADA/ACEITA com XML real; as 241 NFC-e restantes; revogação do certificado.
