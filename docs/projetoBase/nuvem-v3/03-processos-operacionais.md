# Nuvem V3 — Processos operacionais

**Versão 0.1 | 01/12/2026 | Documento-base conceitual**

## 1. Modelo comum de execução
Operador define intenção no CP → CP autoriza e registra → CM coordena → Agent valida e executa → Agent reporta → CM consolida → CP apresenta resultado. Operações devem possuir identidade, destino, revisão, validade, estado persistente e proteção contra repetição. O Agent aceita somente tipos de tarefa autorizados e verifica a assinatura da Matriz. Falhas não podem ser reportadas como sucesso.

## 2. Inicialização da Matriz
1. Preparar a VPS inicial e instalar o Agent por mecanismo de bootstrap confiável.
2. Preparar PostgreSQL exclusivo e CP, credenciais, raiz de confiança e entrada HTTPS quando necessária.
3. CP autoriza diretamente a preparação do banco e Gateway do CM, sem depender do CM.
4. Inicializar o CM e validar sua comunicação com CP e Agents.
5. Passar à coordenação normal pelo CM.
O instalador inicial e o canal direto CP–Agent são capacidades propostas, ainda a especificar. Devem evitar dependência circular de Registry, DNS, segredos ou banco do CM.

## 3. Cadastro de VPS
Operador cadastra a VPS no CP; instalador prepara o Agent com autorização de ingresso limitada; Agent registra identidade e inventário; CP valida e emite credencial individual; CM passa a acompanhar a máquina. O ingresso deve ser automatizado, revogável e não reutilizar credenciais de outras VPS.

## 4. Instalação e distribuição de serviços
Operador seleciona serviço e VPS no CP. CM valida recursos, portas, dependências e permissões. Agent baixa artefato autorizado, verifica integridade, aplica configuração, prepara dependências, inicia e testa saúde. Caddy e Gateway são configurados quando necessários. Aplicações recebem endpoints estáveis, não localização física de outros serviços. Transferir aplicações exige tratamento de estado persistente e tráfego, quando aplicável.

## 5. Criação e expansão de cluster
- Criação: CP define cluster, bancos e VPS participantes. CM coordena rede, certificados, volumes e configuração. Agent inicia os processos e um executor autorizado realiza a inicialização única. Persistir a identidade do cluster e validar acesso antes de liberar aplicações.
- Expansão: selecionar VPS no CP; Agent configura rede e nó com os endereços de ingresso do cluster existente. Não executar nova inicialização. CockroachDB replica e redistribui; CM acompanha saúde e réplicas antes de concluir.
- Remoção: validar capacidade e quórum, retirar o nó do roteamento, descomissionar conforme procedimento do motor, confirmar redistribuição e somente então remover recursos autorizados. Transferência segue adicionar substituto, validar e retirar antigo.
Uma VPS pode pertencer a vários clusters. A quantidade de nós não garante alta disponibilidade se compartilham domínio de falha. O painel deve distinguir estado desejado, em execução, observado e falha.

## 6. Rede e Gateway
CP autoriza participantes e topologia. CM coordena endereços e informações públicas. Agent gera chave privada local, aplica WireGuard, firewall e rotas, verifica conectividade e preserva última configuração válida. Tráfego entre nós não passa obrigatoriamente pelo CP ou CM. Gateway recebe listeners e destinos autorizados, testa saúde e encaminha novas conexões. Alterações devem preservar endpoints das aplicações. Não expor bancos publicamente como fallback de falha da VPN.

## 7. Atualização de aplicações e Agent
CP publica versão e manifesto autorizado; CM planeja distribuição e dependências; Agent verifica artefato, prepara atualização, executa migrações quando exigidas e valida saúde. A ordem entre aplicação e schema depende da compatibilidade da versão. Instâncias redundantes são atualizadas gradualmente quando possível. O Agent utiliza mecanismo local recuperável para substituir seu próprio executável. CP e CM exigem caminhos de atualização que não dependam exclusivamente do componente sendo atualizado.

## 8. Atualização do motor CockroachDB
CP autoriza versão suportada; CM verifica caminho de upgrade, backup, saúde, réplicas e quórum. Agent retira nó do encaminhamento de novas conexões, realiza drenagem conforme motor, atualiza e reinicia. Validar saúde antes do próximo nó. Finalizar a versão do cluster apenas após validação de todos os nós e das condições de rollback. Cluster de um nó exige janela de indisponibilidade; dois nós não garantem tolerância a falhas; três ou mais exigem replicação e domínios de falha adequados. Conexões podem cair e aplicações precisam reconectar.

## 9. Migrações de estrutura dos bancos
Cada serviço é proprietário de suas migrações. CP autoriza pacote versionado e verificado; CM seleciona Agent; DB Updater interno recebe credencial temporária e conecta ao banco correto. Executa migrações com histórico persistente, controle de concorrência e verificação de resultado. Uma migração lógica por banco, nunca por nó. Em caso de interrupção, verificar estado real e tarefas de schema do motor antes de retomar. A substituição do executor exige impedir concorrência com o anterior; mecanismo específico de exclusão/fencing deve ser definido por motor. Migrações do CP usam caminho independente do CM. Não executar SQL arbitrário nem presumir rollback automático de DDL.

## 10. Segurança e renovação
HTTPS + tokens individuais para APIs; assinatura administrativa da Matriz para comandos dos Agents; SQL + TLS e credenciais específicas para bancos; WireGuard + TLS entre nós. CP autoriza rotação e revogação; CM coordena; Agent aplica. Renovação deve ser automática e não substituir unilateralmente a raiz de confiança. Comandos e artefatos devem ser verificados separadamente. Segredos não devem aparecer em logs. Certificados, tokens e permissões precisam de validade e escopo definidos posteriormente.

## 11. Falhas e recuperação
| Falha | Comportamento pretendido |
|---|---|
| CP indisponível | Operações existentes continuam conforme configuração e autorização válidas; novas autorizações podem parar |
| CM indisponível | Agents mantêm serviços locais; CP dispõe de canal restrito para recuperação do CM |
| Agent indisponível | Processos supervisionados continuam quando possível; gerenciamento local temporariamente indisponível |
| Gateway indisponível | Reconectar por endpoint redundante, se configurado |
| Nó indisponível | Cluster opera enquanto mantiver quórum e réplicas necessárias |
| VPN indisponível | Diagnóstico e reparo local limitado, sem fallback público |
| CMC indisponível | Sistemas locais seguem políticas válidas; atualizações e operações remotas podem parar |
| CMD indisponível | Sites mantêm apenas funções independentes; pedidos/pagamentos dependentes podem parar |
| Caddy indisponível | Entrada afetada, salvo redundância |

Recuperação local deve usar última configuração válida, tentativas limitadas e diagnóstico. Não reiniciar simultaneamente nós críticos. Não recriar cluster por detectar indisponibilidade. Recuperação de CM usa configuração essencial protegida no CP e canal administrativo independente; restauração do CP precisa de mecanismo externo ao próprio CP.

## 12. Backup e restauração
CP define política; CM coordena; Agent executa backups autorizados para destino externo protegido. Verificar integridade e testar restauração. Restaurar exige identificar banco/cluster, ponto de recuperação, impacto e autorização; evitar sobrescrever dados ativos sem procedimento explícito. Backup do CP deve ser independente do CM. Frequência, retenção, criptografia, RPO/RTO e estratégia de recuperação ficam para projeto técnico.

## 13. Validações futuras
Auditar componentes existentes e compatibilidade SQL/licenciamento CockroachDB; definir contratos de API, identidade, bootstrap, rotação, exclusão de tarefas e failover; testar instalação compacta e distribuída, expansão, perda de VPS, falha de VPN, atualização interrompida, migração concorrente, recuperação do CM e restauração do CP. Validar escala horizontal e isolamento de clientes, pagamentos e sites. Nenhum processo deste documento representa teste executado ou autorização de deploy.
