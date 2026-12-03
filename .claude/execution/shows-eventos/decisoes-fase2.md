# Decisões do usuário — Fase 2 (23/11/2026). Fonte: mensagem do usuário; não substitui contador nem advogado.

A Fase 1 segue funcionando. A cobrança automática continua DESABILITADA (servidor, interface e licença) até: parecer do contador; validação jurídica; documento fiscal e classificação definidos; ajustes decorrentes; homologação fiscal e funcional; testes de integração PDV/Financeiro; testes de divisão, transferência, cancelamento e estorno; validação offline/sincronização; autorização expressa de implantação. Nada de push, deploy, migração produtiva, cobrança real ou reprocessamento histórico.

## Produto
- D01 Comanda de balcão vinculada a mesa: NÃO cobra. Só contas abertas pela equipe no fluxo de mesas elegíveis.
- D02 SEM tolerância automática de 30 min. Cobrança exige simultaneamente: show em execução + horário dentro do intervalo autorizado + área elegível + condições atendidas. Show que passa do previsto: o gerente pode PRORROGAR o término (registro de usuário, horário, justificativa, auditoria). Nunca cobrar retroativamente contas abertas com o show encerrado, suspenso ou com horário expirado.
- D03 Cancelar mesa só com couvert, antes da finalização: permitido com motivo obrigatório + auditoria, sem autorização de gerente. Após pagamento, emissão fiscal ou confirmação financeira: só os fluxos autorizados de cancelamento/estorno.
- D04 Isenção: só gerente/supervisor com permissão específica; motivo, usuário, data/hora; registrar valor originalmente devido e valor dispensado; sem isenção silenciosa.
- D05 Mesa sem área: NÃO cobra (ausência de área nunca autoriza cobrar na filial toda).
- D06 Falha na avaliação do couvert: abrir a conta SEM couvert; registrar divergência (conta, show, filial, motivo técnico); não interromper o atendimento; não adicionar a cobrança depois automaticamente.
- D07 Conta só com couvert: suporte técnico aprovado; habilitação comercial BLOQUEADA até manifestação jurídica e fiscal; deve poder ser desabilitada por configuração.
- D08 Conta aberta já isenta: permitida com autorização + motivo, vinculada à conta original e ao show.
- D09 Mudar tipo da comanda com couvert ativo incompatível com o novo canal: RECUSAR; exigir remoção/regularização expressa e autorizada, com auditoria; nunca converter automaticamente cobrança em isenção nem remover valor sem motivo.

## Complementares
- Por conta = padrão de produto, sem habilitação até aprovação jurídica. Por pessoa suportado, com nº de pessoas informado e validado antes da cobrança.
- Impedir duas cobranças automáticas na mesma conta (sem regra de composição nesta fase).
- Preço: nunca alterar cobranças já aplicadas; alteração versionada e sujeita às regras de divulgação.
- Show interrompido: suspender imediatamente novas cobranças, preservar registros.
- QR Code: fora da cobrança automática até haver fluxo de informação prévia juridicamente aprovado.
- Contestação: sem devolução parcial pós-fiscalização por mecanismo que não emita o documento fiscal eventualmente exigido.

## Tarefas neutras autorizadas (cobrança desabilitada)
- A. Natureza da linha de venda e dos eventos: identificação explícita (mercadoria, serviço, couvert artístico, outras); compatível com vendas existentes; NÃO mudar classificação fiscal atual, NÃO presumir tributação do couvert, NÃO alterar o conteúdo das emissões fiscais.
- B. Resultados sem dupla contagem: couvert separado do consumo; total conciliável com as vendas registradas; nunca somar duas vezes nem classificar como alimentos/bebidas.
- C. Índices de custo (consulta eficiente dos custos dos eventos); sem alterar lançamentos históricos, classificações contábeis ou saldos.
- D. Relatório de conciliação: cobranças previstas, aplicadas, isenções e motivos, cancelamentos e estornos, valores recebidos, divergências de sincronização, diferenças PDV × Financeiro × resultados do show; rastreável por show, filial, conta e identificador de operação; estrutura pronta sem cobrança real.
- Restrições: mapear antes os arquivos e as alterações de outras frentes; só aditivo e retrocompatível; preservar contratos de venda, eventos e snapshots fiscais; testar em banco isolado sem reprocessar histórico; testes de regressão, concorrência e idempotência; não editar trechos de outras sessões; sem deploy/push/migração produtiva.

## Pendências da Fase 1 decididas
- Custo na margem: usar realizado onde houver e previsto nos demais; rotular SEMPRE "margem estimada" enquanto qualquer previsto substituir realizado; exibir total de custos realizados, total de previstos usados, % de cobertura do realizado e itens sem custo conhecido; custo desconhecido nunca é zero; só chamar de realizada quando todos os custos necessários estiverem apurados.
- Área no assistente: rascunho sem área permitido; área válida exigida antes de agendar (quando a configuração exigir); campo pendente indicado.
- Plano comercial: `shows` = módulo adicional licenciado SEPARADAMENTE; não habilitar automaticamente em todos os clientes; separar (1) gestão de shows/agenda/artistas/resultados e (2) cobrança automática de couvert no PDV (liberação independente); não inventar nomes de planos nem alterar contratos comerciais sem mapear o Control Plane.

## Reservas de numeração (migrações do servidor; 20270106 é de outra frente)
- 20270107_venda_item_natureza (A) · 20270108_shows_custo_indices (C) · 20270109 reservado (D, se precisar) · 20270110+ livres. Control Plane: 20271119 reservado.
- Outra sessão está alterando modulos/venda/venda-pagamento.repositorio.ts: NÃO editar.
