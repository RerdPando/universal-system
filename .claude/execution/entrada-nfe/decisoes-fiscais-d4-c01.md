# Decisões fiscais em aberto da entrada de NF-e: D4 e C-01

Documento para encaminhamento ao fiscal / contador responsável.
Data de redação: 16/11/2026. Redigido pela equipe de desenvolvimento, sem decisão tributária presumida.

Convenções deste documento:

- **[FATO DA NORMA]**: texto lido em fonte oficial nesta redação (indicada). Mesmo assim, foi lido por leitor automático de páginas; a conferência do texto literal no portal continua recomendada.
- **[FATO DO SISTEMA]**: comportamento verificado no código em 16/11/2026 (referências no Anexo A).
- **[INFERÊNCIA]**: raciocínio da equipe técnica. Não é norma e não deve ser tomado como tal.
- **[NÃO CONFERIDO]**: ponto que não foi possível confirmar em fonte oficial.

Nada neste documento autoriza alteração da escrituração, da manifestação ou da EFD. O sistema segue com o comportamento conservador descrito na seção 3.

---

## 1. Decisão D4: prazo da manifestação conclusiva (notas autorizadas antes de 01/06/2026) e prazo da retificação

### 1.1 Descrição exata da decisão

D4 tem duas partes.

**D4-a. Qual prazo vale para a manifestação conclusiva do destinatário (Confirmação da Operação, Desconhecimento da Operação, Operação não Realizada) quando a NF-e foi autorizada antes de 01/06/2026?**
A regra passou de 180 para 90 dias contados da autorização, com efeitos a partir de 01/06/2026. O texto lido não diz o que acontece com as notas autorizadas antes dessa data. Falta decidir qual contagem o sistema deve mostrar e alertar para essas notas.

**D4-b. Qual é o prazo da retificação da manifestação conclusiva?**
O sistema permite registrar cada tipo de manifestação conclusiva até duas vezes (vale a mais recente). O §3º da cláusula décima quinta-C do Ajuste SINIEF 07/05 fixa um prazo para essas retificações. Falta confirmar como ele deve ser lido e se o sistema deve avisar ou bloquear.

### 1.2 Regra atual do sistema (comportamento conservador vigente)

- [FATO DO SISTEMA] O prazo da conclusiva é de 90 dias contados da data de autorização da NF-e, **se a data em que se avalia é 01/06/2026 ou posterior**. Antes disso, 180 dias. Ou seja, a vigência é escolhida pela data da consulta, não pela data de autorização da nota (`manifestacao.ts:50-58`). Efeito: hoje, toda nota, inclusive a autorizada em 2025 ou no início de 2026, é medida em 90 dias. O código registra que esta é a "leitura literal do aviso" e que a interpretação para notas antigas está pendente do fiscal (`manifestacao.ts:46-49`).
- [FATO DO SISTEMA] Os prazos servem apenas para informação na tela. O envio da manifestação **não é bloqueado** pelo sistema; quem rejeita fora do prazo é a SEFAZ (Ambiente Nacional), com o código 596 (`manifestacao.ts:13-14`). A manifestação conclusiva é sempre manual.
- [FATO DO SISTEMA] Retificação: cada tipo conclusivo aceita no máximo 2 registros (`manifestacao.ts:38, 112-114`). **Não há controle do prazo de 30 dias da retificação**: o sistema não calcula, não avisa e não bloqueia. Quem decide é o Ambiente Nacional.
- [FATO DO SISTEMA] A "coluna de prazo por documento" na tela ainda não existe. A função que calcula o prazo (`prazosDaManifestacao`) só é usada hoje na regra da ciência automática, que é opcional por filial (`manifestacao.ts:128-136, 142-156`).
- [FATO DO SISTEMA] Com a entrada já confirmada no estoque, o sistema recusa a manifestação negativa (Desconhecimento / Operação não Realizada) e orienta que isso depende de estorno, fora do escopo atual (`manifestacao.ts:98-100`).

### 1.3 Normas conferidas

- [FATO DA NORMA] Ajuste SINIEF 14/26 (publicado no DOU em 09/04/2026), cláusula primeira, inciso II, que altera a cláusula décima quinta-C do Ajuste SINIEF 07/05: os eventos Confirmação, Desconhecimento e Operação não Realizada "poderão ser registrados em até 90 (noventa) dias, contados a partir da data de autorização da NF-e". Fonte: CONFAZ, https://www.confaz.fazenda.gov.br/legislacao/ajustes/2026/AJ014_26
- [FATO DA NORMA] Cláusula terceira do Ajuste 14/26: o inciso II produz efeitos a partir do primeiro dia do segundo mês subsequente à publicação, isto é, **01/06/2026**. O texto lido **não traz regra de transição** para NF-e autorizadas antes dessa data.
- [FATO DA NORMA] Texto consolidado do Ajuste SINIEF 07/05, cláusula décima quinta-C (fonte: CONFAZ, https://www.confaz.fazenda.gov.br/legislacao/ajustes/2005/AJ_007_05):
  - caput: 90 dias da autorização, versão vigente desde 01/06/2026; 180 dias na versão de 11/12/2020 a 31/05/2026;
  - §1º: o prazo do caput não se aplica às situações do Anexo II;
  - §2º (desde 01/08/2024): cada evento pode ser registrado até duas vezes, valendo apenas o de registro mais recente;
  - **§3º: "as retificações a que se refere o § 2º poderão ser realizadas em até 30 (trinta) dias, contados da primeira manifestação"**;
  - §5º: registrada a Ciência da Emissão, passa a ser obrigatório registrar um dos eventos do caput;
  - §6º (desde 01/06/2026): se nenhum dos eventos do caput for registrado em 90 dias da autorização, considera-se ocorrida a operação, com os mesmos efeitos da Confirmação da Operação (180 dias entre 01/06/2022 e 31/05/2026).
- [NÃO CONFERIDO] O aviso do portal nacional da NF-e de 27/05/2026 e a Nota Técnica 2020.001 v1.60 foram lidos numa sessão anterior (registro do checkpoint T02), mas **não puderam ser reabertos nesta redação** (o portal respondeu com redirecionamentos sem fim). Recomenda-se que o fiscal os reconfira.
- [NÃO CONFERIDO] Se o Ambiente Nacional rejeita a retificação fora dos 30 dias e com qual código de retorno. Nenhum código foi inventado: o simulador do sistema não implementa essa rejeição.

### 1.4 Alternativas possíveis

**D4-a (notas autorizadas antes de 01/06/2026)**

| | Alternativa | Como o sistema contaria |
|---|---|---|
| A1 | Vigência pela data da consulta (atual) | Qualquer nota, até as antigas, 90 dias da autorização. |
| A2 | Vigência pela data de autorização | Autorizada até 31/05/2026: 180 dias; a partir de 01/06/2026: 90 dias. |
| A3 | Regra de transição própria que o fiscal conheça | A ser descrita pelo fiscal (por exemplo, contagem especial a partir de 01/06/2026). Nenhuma foi encontrada nos textos lidos. |

Exemplo numérico, nota autorizada em 01/04/2026: A1 vence em 30/06/2026; A2 vence em 28/09/2026. Para uma nota autorizada em 01/02/2026, A1 já venceu em 02/05/2026 e A2 venceu em 31/07/2026.

**D4-b (retificação)**

| | Alternativa |
|---|---|
| B1 | Sistema não controla o prazo; só a SEFAZ rejeita (atual). |
| B2 | Sistema avisa na tela o limite de 30 dias da primeira manifestação, sem bloquear. |
| B3 | Sistema bloqueia a retificação após o limite. |
| B4 | Sistema aplica o limite menor entre 30 dias da primeira manifestação e o prazo do caput (se o fiscal entender que os dois valem em conjunto). |

### 1.5 Consequências de cada alternativa

**D4-a**

- A1: é a leitura mais restritiva e a mais segura contra perda de prazo, porque apresenta o menor prazo. Risco: pode mostrar como "vencida" uma nota que ainda estaria no prazo de 180 dias. Efeito operacional: a nota vencida ficaria sem alerta útil e o operador poderia deixar de tentar manifestar. Efeito fiscal: se a regra efetiva for A2, o sistema teria dado como encerrado um prazo que ainda corria. Se a regra efetiva for A1 e o sistema usasse A2, o oposto: o operador tentaria manifestar e levaria 596.
- A2: reflete a lógica de "regra vigente na data do fato" (a autorização). Risco: se a regra efetiva for A1, o sistema mostraria prazo que já terminou, e o operador contaria com um prazo que não existe. Fiscalmente, atenção ao §6º: vencido o prazo sem manifestação, a operação é considerada ocorrida com efeito de Confirmação. A diferença entre A1 e A2 muda a data em que isso passa a valer para as notas antigas.
- A3: depende do texto que o fiscal indicar. O sistema só implementaria depois de a regra ser descrita por escrito.
- Em qualquer alternativa: como o sistema não bloqueia o envio, o efeito real de A1/A2 é no **aviso** mostrado ao operador. A decisão definitiva continua com a SEFAZ.

**D4-b**

- B1: nenhuma mudança. O operador só descobre o limite quando a SEFAZ rejeita. Efeito operacional: uma manifestação feita por engano (por exemplo, Desconhecimento) pode ficar sem correção possível se o prazo de 30 dias tiver passado, e o documento permanece recusado no sistema (`status-documento-recebido.ts`: "a retificação volta").
- B2: reduz o risco acima sem criar bloqueio indevido. Custo: depende de a contagem estar certa; se o fiscal ler o §3º de outro modo, o aviso pode ficar errado (por exemplo, contar da primeira manifestação do mesmo tipo e não da primeira de qualquer tipo).
- B3: protege o operador de tentativas inúteis, mas um bloqueio com interpretação errada impede uma retificação que a SEFAZ aceitaria. Maior risco operacional.
- B4: só faz sentido se o fiscal confirmar que os prazos se somam como restrição.

### 1.6 Recomendação técnica (INFERÊNCIA, não é norma)

- D4-a: manter **A1 como alerta, sem bloqueio**, enquanto a transição não for esclarecida, e mostrar na tela o texto "interpretação pendente do fiscal" nas notas autorizadas antes de 01/06/2026. Razão: o aviso do portal diz "a partir de 01/06/2026 o prazo ... será alterado de 180 para 90 dias, contados da data de autorização" (conforme registrado no checkpoint T02, não reaberto nesta redação), o que favorece a leitura literal A1, e é a opção que não deixa o operador contar com um prazo que talvez não exista. Se o fiscal confirmar A2 ou A3, a mudança é pequena e localizada.
- D4-b: adotar **B2** (aviso, sem bloqueio) quando a leitura do §3º for confirmada. Não bloquear: quem rejeita é o Ambiente Nacional.
- Em ambos: a manifestação conclusiva segue sempre manual e nenhuma é enviada automaticamente.

### 1.7 Perguntas para o fiscal / contador (texto para copiar e enviar)

> **Contexto:** Sistema de gestão de restaurante que importa NF-e de compra pela distribuição de DF-e e permite manifestação do destinatário (manual para as conclusivas). Competência do ajuste: Ajuste SINIEF 14/26 (efeitos em 01/06/2026), que reduziu o prazo das manifestações conclusivas da cláusula 15-C do Ajuste SINIEF 07/05 de 180 para 90 dias, contados da autorização. UF: [informar, p.ex. GO]. Regime tributário da empresa: [Simples Nacional / Lucro Presumido / Lucro Real].
>
> **Pergunta 1.** Para NF-e autorizadas **antes de 01/06/2026** e ainda sem manifestação conclusiva em 01/06/2026, o prazo é: (a) 90 dias da autorização, aplicado a partir de 01/06/2026 (portanto, já vencido em 01/06/2026 para as autorizadas antes de 03/03/2026); (b) 180 dias da autorização, por ter sido autorizada sob a regra antiga; ou (c) outra regra de transição? Se for (c), qual o texto de referência?
>
> **Pergunta 2.** O §6º da cláusula 15-C ("considera-se ocorrida a operação, com os mesmos efeitos da Confirmação da Operação") se aplica da mesma forma às notas autorizadas antes de 01/06/2026? A partir de qual data, nesses casos?
>
> **Pergunta 3.** O §3º diz que as retificações do §2º podem ser feitas "em até 30 dias, contados da primeira manifestação". A "primeira manifestação" é a primeira de qualquer evento (inclusive a Ciência da Emissão), a primeira conclusiva da nota, ou a primeira do mesmo tipo de evento? E o prazo de 30 dias convive com o de 90 dias da autorização (a retificação precisa estar dentro dos dois)?
>
> **Pergunta 4.** Há orientação do Ambiente Nacional ou da UF sobre o código de rejeição quando a retificação ocorre fora dos 30 dias, e sobre o que fazer quando uma manifestação negativa foi registrada por engano e o prazo passou?
>
> **Pergunta 5.** Aprova que o sistema apenas **avise** o limite (sem bloquear o envio) e deixe a rejeição para a SEFAZ?
>
> **Pergunta 6.** O prazo do caput também se aplica a notas de todas as espécies de operação que o restaurante recebe, ou há situação do Anexo II (§1º) relevante para fornecedores deste perfil?

---

## 2. Decisão C-01: tratamento na EFD (COD_SIT) e reversão de crédito de NF-e cancelada ou denegada depois da entrada confirmada (defeito FISC-B-001)

### 2.1 Descrição exata da decisão

Uma NF-e de compra foi importada, conferida e teve a **entrada confirmada** no sistema (estoque recebido, custo calculado, crédito e escrituração gravados). Depois, o emitente **cancelou** a nota (evento 110111) ou a SEFAZ a **denegou**. O que deve acontecer:

1. Na **EFD ICMS/IPI**, como o documento deve ser informado no registro C100 (código de situação COD_SIT: 02 cancelado? 03 extemporâneo de cancelado? permanece 00? fora do arquivo?) e em qual competência;
2. com o **crédito** de ICMS (e demais tributos) já apropriado: deve ser revertido/estornado, em qual período e por qual mecanismo (retificação da EFD da competência da entrada, ou ajuste na competência corrente);
3. se a EFD da competência da entrada **já foi entregue**: retificar ou não;
4. com o **estoque e o custo** já lançados: quem estorna e com que documento.

### 2.2 Regra atual do sistema (comportamento conservador vigente)

- [FATO DO SISTEMA] A entrada confirmada é **terminal e não é desfeita** pelo cancelamento. Só a situação do documento muda para CANCELADA (ou DENEGADA); o estoque, o custo, a escrituração e o crédito ficam como estavam (`processamento-dfe.servico.ts:152-158`; `evento-recebido.ts:30-36`).
- [FATO DO SISTEMA] O cancelamento posterior abre um **alerta CRÍTICO** no monitor e uma **ocorrência** (gravidade CRÍTICA se a entrada estava confirmada, ALTA se estava em conferência), com responsável, providências e encerramento justificado. A ocorrência é só registro: não estorna estoque, não altera a escrituração e não decide o tratamento tributário (`ocorrencia.servico.ts:24-39, 93-113`).
- [FATO DO SISTEMA] Na **EFD**, a entrada confirmada continua saindo no C100 como **regular (COD_SIT 00)**, com os valores e o crédito (`montagem.ts:379` e `:410`). O seletor das entradas da competência não filtra pela situação na SEFAZ (`efd.repositorio.ts:26-35`).
- [FATO DO SISTEMA] Mitigação adicionada (T13): ao gerar a EFD, a entrada cancelada/denegada gera a inconsistência **ENTRADA_CANCELADA_APOS_CONFIRMACAO, severidade ERRO**, com a chave da nota, dizendo que o contador decide antes de entregar (`efd-icms-ipi.gerador.ts:142-145`; `inconsistencias.ts:28-32`).
- [FATO DO SISTEMA] **A inconsistência não bloqueia**: a regra do projeto é "gera e aponta". O arquivo da EFD sai com a nota ainda como COD_SIT 00 e crédito; o apontamento aparece na execução e na linha do tempo, que fica em tom de alerta (`inconsistencias.ts:3-5`; `linha-do-tempo-obrigacao.servico.ts:45-46`). **O arquivo gerado, sozinho, ainda contém a nota cancelada como regular.** Não conferi se o ato de marcar a EFD como entregue exige a leitura desse apontamento.
- [FATO DO SISTEMA] O sistema já sabe montar o C100 de documento **próprio** cancelado como COD_SIT 02, só com os campos-chave e sem C170/C190 (`montagem.ts:185-187`). Para entrada de terceiro isso **não está ligado**, de propósito, porque a decisão é do contador.
- [FATO DO SISTEMA] Notas recebidas **sem** entrada confirmada e canceladas/denegadas são excluídas do apontamento "recebida sem entrada" (`efd-icms-ipi.gerador.ts:119-131`).

### 2.3 Normas e fontes conferidas

- [FATO DA NORMA, fonte secundária] Tabela de códigos COD_SIT da EFD ICMS/IPI: 00 regular; 01 escrituração extemporânea de documento regular; **02 documento cancelado**; **03 escrituração extemporânea de documento cancelado**; 04 e 05 (NF-e/NFC-e/CT-e denegado; numeração inutilizada) **descontinuados**; 06/07 complementar; 08 regime especial. Fonte: reprodução do Guia Prático em https://vriconsulting.com.br/guias/guiasIndex.php?idGuia=216 (não é o portal oficial; a página indica descontinuação dos códigos 04/05 "a partir de 31/12/2022" numa seção e "janeiro de 2023" em outra).
- [FATO DA NORMA, fonte secundária] No C100 com COD_SIT 02 informa-se apenas REG, IND_OPER, IND_EMIT, COD_MOD, COD_SIT, SER, NUM_DOC e a chave, sem registros filhos (reprodução do Guia em vriconsulting.com.br, registro C100).
- [NÃO CONFERIDO] O texto do Guia Prático oficial no portal do SPED (v3.2.2): o servidor da Receita recusou a conexão nesta redação. A conferência no documento oficial é necessária.
- [NÃO CONFERIDO] **Nenhuma norma sobre a reversão do crédito** de NF-e de entrada cancelada depois de escriturada foi encontrada em fonte oficial nesta redação. Não se cita artigo de lei ou de regulamento. A regra de estorno/retificação deve vir do contador, com a legislação de Goiás.
- [NÃO CONFERIDO] A Nota Técnica de Malha 105 da SEFAZ-GO (julho/2026, cruzamento de NF-e autorizadas com documentos escriturados como "02") foi localizada, mas o PDF não pôde ser lido. Pelo título, pode ser relevante: o contador deve verificar o que ela pede.

### 2.4 Alternativas possíveis

| | Alternativa | Em resumo |
|---|---|---|
| C1 | Manter o atual | EFD sai com COD_SIT 00 e crédito; apontamento ERRO; o contador corrige fora do sistema antes de entregar. |
| C2 | EFD automática com COD_SIT 02 | Se a nota está cancelada na data da geração, o C100 sai como 02 (campos-chave, sem crédito); a nota some do cálculo do crédito. |
| C3 | Dois tratamentos conforme o momento | Antes da entrega da EFD da competência da entrada: C100 como 02, sem crédito. Depois da entrega: retificação da EFD (ou estorno de crédito na competência corrente), conforme o contador. |
| C4 | Fora do arquivo | A nota cancelada não é informada na EFD da competência. |
| C5 | Decisão registrada por nota | O sistema não escolhe: o contador registra, para cada ocorrência, o tratamento (02, 03, estorno, retificação), e a EFD obedece à decisão registrada. |
| C6 | Para a NF-e denegada | Tratamento próprio (COD_SIT 04 foi descontinuado), a ser indicado. |

Independente da escolha acima, há a decisão operacional separada: **estornar ou não o estoque e o custo** (por exemplo, com devolução, ajuste ou nova entrada quando houver nova nota).

### 2.5 Consequências de cada alternativa

- **C1** (atual). Fiscal: se o contador não corrigir antes de entregar, a EFD leva crédito de nota cancelada (risco de glosa e de cruzamento da malha). Contábil: nada é revertido sozinho. Operacional: depende de alguém tratar a ocorrência e a inconsistência; é o único modo hoje que não decide nada por conta própria.
- **C2.** Fiscal: elimina o crédito indevido no arquivo, mas decide sozinho o COD_SIT e deixa de lado a pergunta da competência e da EFD já entregue. Contábil: o custo e o estoque continuam lançados, divergindo do fiscal (a nota "some" da EFD e continua no estoque). Risco: se a mercadoria realmente chegou (cancelamento indevido ou substituída por outra NF-e), o tratamento pode estar errado.
- **C3.** Fiscal: acomoda os dois momentos, mas precisa de regra clara de retificação e de estorno. Operacional: exige fluxo de retificação da EFD que o sistema só parcialmente possui (versões e substituta existem; o fluxo corretivo da entrada não).
- **C4.** Fiscal: pode resultar em divergência com as NF-e de terceiros cruzadas pelo fisco (documento autorizado na base). Menos informação para o auditor. Só faz sentido se o contador confirmar que a nota cancelada não deve constar.
- **C5.** Maior controle e rastreabilidade, com o custo de implementação (decisão por nota, alteração no gerador). Evita regra única errada. Depende de o contador usar a tela.
- **C6.** Necessária porque a nota denegada tem natureza diferente (irregularidade do emitente/destinatário na autorização). Sem orientação, o sistema só pode apontar.

### 2.6 Recomendação técnica (INFERÊNCIA, não é norma)

- Manter **C1 até a resposta** (nada altera o arquivo sozinho) e, depois da orientação, preferir **C5** (decisão registrada por nota, com justificativa e responsável, usando a ocorrência que já existe) combinada com a regra de cada momento (C3), porque a resposta provavelmente depende de a EFD ter sido ou não entregue e do período.
- Não implementar C2 sozinho: ele é simples, mas decide COD_SIT e crédito sem a regra do contador.
- Se, antes da resposta, o contador quiser uma salvaguarda, a menos invasiva é **tornar a entrega da EFD (marcar como entregue) dependente do encerramento da ocorrência**, sem alterar o conteúdo do arquivo. Esta é uma proposta, não está implementada.
- O fluxo corretivo do estoque e do custo é uma etapa separada (F-ENT-03 do plano de auditoria); não depende da resposta sobre COD_SIT, mas depende da resposta sobre o que fazer com o estoque físico.

### 2.7 Perguntas para o fiscal / contador (texto para copiar e enviar)

> **Contexto:** Sistema de gestão de restaurante que escritura entradas de NF-e de compra e gera a EFD ICMS/IPI. Quando o emitente cancela (evento 110111) ou a SEFAZ denega uma NF-e **depois** de a entrada ter sido confirmada (estoque recebido, custo e crédito de ICMS escriturados), o sistema hoje (i) não estorna estoque, custo nem crédito; (ii) abre uma ocorrência para tratamento manual; e (iii) na EFD gerada ainda informa a nota no C100 como regular (COD_SIT 00), apontando a nota como inconsistência de severidade ERRO, sem bloquear. UF: [informar, p.ex. GO]. Regime tributário: [Simples Nacional / Lucro Presumido / Lucro Real]. Período em que o fato costuma ocorrer: normalmente dias depois da entrada, às vezes depois do fechamento do mês.
>
> **Pergunta 1 (EFD antes da entrega).** Se a nota foi cancelada **antes** de a EFD da competência da entrada ser entregue, o C100 deve ser informado com COD_SIT 02 (apenas campos-chave) e sem crédito, ou a nota deve ficar fora do arquivo? Qual o tratamento para a nota **denegada** (os códigos 04 e 05 foram descontinuados)?
>
> **Pergunta 2 (EFD já entregue).** Se a EFD da competência da entrada **já foi entregue**: retifica-se a EFD daquela competência (C100 como 02 e remoção do crédito), usa-se COD_SIT 03, ou estorna-se o crédito na competência em que o cancelamento foi conhecido? Existe prazo ou condição para a retificação em Goiás (por exemplo, a nota técnica de malha 105 da SEFAZ-GO)?
>
> **Pergunta 3 (crédito).** Quais tributos têm crédito apropriado na entrada (ICMS próprio, ICMS-ST, IPI, PIS/COFINS, conforme o regime) e para quais deles a reversão se aplica? Há base legal específica para citar no registro da decisão?
>
> **Pergunta 4 (estoque e custo).** Se a mercadoria foi fisicamente recebida e o fornecedor cancelou a nota (por exemplo, por erro e vai reemitir), o estoque deve permanecer, ser ajustado, ou devolvido? Qual documento ampara o estoque enquanto não houver nova NF-e? Se a mercadoria não foi recebida, o estorno do estoque e do custo é por ajuste interno?
>
> **Pergunta 5 (manifestação do destinatário).** Se o restaurante já registrou a Confirmação da Operação para essa nota, o cancelamento ainda é possível para o emitente, e isso muda o tratamento? [NÃO CONFERIDO pela equipe técnica]
>
> **Pergunta 6 (regra automática ou por decisão).** Prefere que o sistema aplique automaticamente a regra que for definida, ou que cada caso seja decidido por nota e registrado (justificativa, responsável, evidência) antes de a EFD ser gerada/entregue? Podemos impedir marcar a EFD como entregue enquanto houver ocorrência de cancelamento sem decisão?

---

## 3. Comportamento conservador mantido até a orientação

O que o sistema faz hoje e continuará fazendo até receber a orientação por escrito do fiscal/contador:

**Manifestação (D4)**
- O prazo da conclusiva é calculado em 90 dias da autorização para toda avaliação a partir de 01/06/2026 (A1), apenas como informação. Nada é bloqueado por prazo.
- A manifestação conclusiva é sempre manual. O sistema não envia Confirmação, Desconhecimento nem Operação não Realizada sozinho. A Ciência automática só existe se a filial a habilitar, e só dentro dos 10 dias da autorização.
- O limite de 2 registros por tipo é respeitado; o prazo de 30 dias da retificação **não** é controlado pelo sistema.
- Nenhum prazo, regra ou mensagem será alterado antes da resposta.

**Entrada cancelada/denegada depois de confirmada (C-01)**
- A entrada confirmada não é desfeita; estoque, custo, crédito e escrituração ficam como estavam.
- O sistema registra a ocorrência crítica e o alerta, e aponta a nota na EFD como inconsistência ERRO.
- **O C100 da nota continua saindo como COD_SIT 00, com crédito, até a decisão.** Nenhuma regra de estorno, retificação ou troca de COD_SIT foi aplicada ou será aplicada sozinha.
- Nenhuma EFD foi ou será publicada ou entregue automaticamente. A entrega é um ato manual registrado, e a EFD de homologação não pode ser registrada como entregue.
- Nenhum dado fiscal original (XML do fornecedor) é alterado.
- Este documento não altera código, banco ou regra. Foi escrito sem emitir documento real e sem consultar SEFAZ.

## 4. Pendências desta redação (o que ficou sem conferir)

1. Aviso do portal NF-e de 27/05/2026 e Nota Técnica 2020.001 v1.60: não reabertos (redirecionamentos do portal).
2. Guia Prático da EFD oficial (v3.2.2): servidor da Receita recusou a conexão; COD_SIT lido em reprodução de terceiro.
3. Nota Técnica de Malha 105 da SEFAZ-GO: PDF ilegível pela ferramenta.
4. Texto do Ajuste SINIEF 07/05 e 14/26 lido pelo leitor automático do portal do CONFAZ, não pelo PDF literal.
5. Nenhuma norma sobre reversão de crédito foi encontrada; nenhuma foi presumida.
6. Se a SEFAZ rejeita a retificação fora dos 30 dias (e com qual código): não verificado.

---

## Anexo A. Referências técnicas (para a equipe de desenvolvimento)

Base: `apps/restaurant/server/src/modulos/fiscal/` (exceto onde indicado).

| Assunto | Local |
|---|---|
| Fonte e comentário do prazo | `dominio/entrada/manifestacao.ts:5-16, 40-58` |
| Prazo por data de avaliação | `dominio/entrada/manifestacao.ts:50-58` (`prazoConclusivaDias`) |
| Limite de 2 registros por tipo | `dominio/entrada/manifestacao.ts:38, 112-114` |
| Prazos para tela e ciência automática | `dominio/entrada/manifestacao.ts:124-156` |
| Bloqueio da manifestação negativa com entrada confirmada | `dominio/entrada/manifestacao.ts:98-100` |
| Simulador do AN (596 por marcação) | `apps/restaurant/server/src/testes/an-simulado.ts:278` |
| Situação CANCELADA sem estornar | `aplicacao/distribuicao/processamento-dfe.servico.ts:152-158`; `dominio/entrada/evento-recebido.ts:30-36` |
| Ocorrência (detecção e limites) | `aplicacao/entrada/ocorrencia.servico.ts:24-39, 93-172` |
| Seleção das entradas da EFD (sem filtro de situação) | `persistencia/efd.repositorio.ts:15-44` |
| Apontamento na geração | `aplicacao/obrigacao/efd-icms-ipi.gerador.ts:138-146`; exclusão das recebidas sem entrada em `:119-131` |
| Definição da inconsistência (ERRO, não bloqueia) | `dominio/obrigacao/inconsistencias.ts:3-5, 28-32` |
| COD_SIT fixo 00 na entrada | `dominio/obrigacao/efd/montagem.ts:379, 410`; molde COD_SIT 02 (próprias) em `:185-187` |
| Teste do defeito | `entrada.auditoria.test.ts` EN-43 (`:334-360`) |
| Registro dos achados | `docs/plano-auditoria-fiscal/evidencias/fase-b/bugs.md` (FISC-B-001), `contador.md` (C-01, C-04), `entrada.md` (FISC-ENT-002), `sped.md` (PI-1) |
| Plano e checkpoint | `docs/plano-melhoria-entrada-nfe/01-visao-geral-e-decisoes.md` §3; `.claude/execution/entrada-nfe/checkpoint.md` (T02/D4, T13) |

Observação para a equipe: o código de `manifestacao.ts` atribui os 180 dias ao "Ajuste SINIEF 44/20 e v1.50 da NT" (`:51`) e o comentário do simulador usa "90 dias" fixo na mensagem 596 (`an-simulado.ts:278`); ambos coerentes com o que foi lido, e nada foi alterado.
