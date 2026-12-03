# Nuvem V3 — Serviços e responsabilidades

**Versão 0.1 | 01/12/2026 | Documento-base conceitual**

## 1. Caddy
**Instâncias:** uma por VPS com entrada HTTP/HTTPS, por padrão. **Gestão:** Agent.
Responsável por HTTPS, certificados, domínios, proxy reverso e rotas autorizadas. Pode balancear HTTP quando configurado. Não gerencia SQL, regras de negócio ou autorização administrativa da infraestrutura. Não precisa existir em VPS exclusivamente privadas.

## 2. ControlPlane (CP)
**Instâncias:** uma ativa. **Banco:** PostgreSQL exclusivo, local ou remoto. **Comunicação:** HTTPS e tokens; autoridade de assinatura dos comandos administrativos. **Atualização:** Agent autorizado, sem depender do CM para recuperação.
Responsabilidades: cadastro e gestão do ecossistema; inventário de VPS, Agents, serviços e clusters; políticas de segurança e topologia desejada; autorização de instalações, atualizações e remoções; integração com CM, CMC e CMD; catálogo de versões e artefatos; auditoria; informações protegidas de recuperação do CM. Autoriza distribuição de imagens e binários, que são baixados diretamente da fonte autorizada.
Limites: não executa comandos locais nas VPS nem encaminha cada consulta SQL. Seu banco não depende dos Gateways ou clusters operacionais. A independência lógica não elimina falhas físicas compartilhadas quando tudo está na mesma VPS.

## 3. CloudManager (CM)
**Instâncias:** uma ou múltiplas. **Banco:** próprio, via DB Gateway. **Comunicação:** HTTPS + token. **Atualização:** coordenada pelo CP e executada pelo Agent.
Responsabilidades: gerenciar Agents, inventário observado, recursos e saúde; planejar e coordenar instalações, atualizações, remoções e recuperação; administrar clusters, Gateways e Network Manager; distribuir configurações WireGuard autorizadas; acompanhar backups e migrações; reportar resultados ao CP.
Limites: não substitui a autoridade do CP, não replica dados por conta própria e não deve depender de si mesmo para sua recuperação. Múltiplas instâncias exigem coordenação de tarefas, exclusão de concorrência e estado compartilhado.

## 4. CloudManagerClient (CMC)
**Instâncias:** uma ou múltiplas. **Banco:** próprio via Gateway. **Comunicação:** HTTPS + tokens específicos. **Atualização:** CP autoriza, CM coordena, Agent executa.
Responsabilidades: dados e instalações dos clientes, comunicação com instaladores e atualizadores, versões disponíveis e instaladas, acompanhamento de atualizações e saúde, intercâmbio de informações com CP. Licenciamento permanece sob autoridade do CP, conforme contrato a validar.
Limites: não administra VPS diretamente, não acessa bancos de outros serviços sem autorização e não precisa conhecer a localização dos nós.

## 5. CloudManagerDelivery (CMD)
**Instâncias:** uma ou múltiplas. **Banco:** próprio via Gateway. **Comunicação:** HTTPS + token. **Atualização:** CP autoriza, CM coordena, Agent executa.
Responsabilidades: gestão dos sites e plataforma delivery, configurações e domínios, coordenação de pedidos e pagamentos, integração com provedores de pagamento e notificações, comunicação com CP e Site Instances. Solicita ao CM instalações e atualizações de sites.
Limites: não executa comandos nas VPS diretamente. Pagamentos e eventos precisam de idempotência e controle de concorrência; contratos financeiros detalhados ficam para especificação posterior.

## 6. Site Instance
**Instâncias:** conforme demanda. **Banco:** autorizado para o site/cliente, quando necessário. **Comunicação:** HTTPS + token com CMD. **Atualização:** solicitada pelo CMD, coordenada pelo CM, executada pelo Agent.
Responsabilidades: interface pública e ações do consumidor, catálogo, carrinho, pedidos, entrega/retirada, personalização e interação com CMD para pagamentos. Não possui acesso administrativo à infraestrutura nem a dados de outros clientes. Modelo de isolamento e escala deve ser validado.

## 7. Agent Universal
**Instâncias:** uma por VPS gerenciada. **Comunicação:** HTTPS + token individual; valida assinatura dos comandos da Matriz. **Estado:** persistente localmente. **Atualização:** autorizada pelo CP, coordenada pelo CM, aplicada por mecanismo local recuperável.

| Módulo interno | Responsabilidade |
|---|---|
| Service Manager | Instalar, configurar, iniciar, parar e remover serviços |
| Service Updater | Atualizar binários e imagens autorizados |
| Network Controller | Aplicar e reparar WireGuard, rotas e firewall |
| DB Node Manager | Inicializar, integrar, atualizar e retirar nós |
| DB Updater | Executar migrações autorizadas por banco |
| Gateway Manager | Configurar listeners, destinos e saúde |
| Caddy Manager | Aplicar rotas e configurações de exposição |
| Health Monitor | Diagnóstico, monitoramento e recuperação local limitada |
| Security Manager | Validar comandos e administrar credenciais locais |
| Backup Manager | Executar tarefas autorizadas de backup e restauração |

Os módulos compartilham comunicação, fila de tarefas, logs e estado local. Não são serviços permanentes separados. O DB Updater pode executar em qualquer Agent autorizado com conectividade ao destino; credenciais de migração são específicas e temporárias. Não aceita SQL administrativo arbitrário. A atualização do próprio Agent exige supervisor ou mecanismo local independente para recuperar falhas.

## 8. DB Gateway universal
**Instâncias:** uma por VPS que necessite dele, por padrão; múltiplos Gateways na infraestrutura. **Atualização:** Agent. **Comunicação:** SQL + TLS, local ou remota conforme política.
Responsabilidades: encaminhar conexões a um ou múltiplos clusters configurados; balancear novas conexões; verificar saúde; retirar destinos indisponíveis; manter configuração válida localmente. Não interpreta regras de negócio, não executa migrações e não replica dados. O banco autentica e autoriza o usuário. Pode estar junto de um nó ou separado.

## 9. CockroachDB Node
**Instâncias:** zero ou múltiplas por VPS, preferencialmente um nó por cluster por máquina. **Atualização:** Agent sob coordenação. **Comunicação:** TLS; WireGuard para tráfego privado entre máquinas.
Responsabilidades: armazenamento, consenso, replicação, execução SQL, redistribuição e autorização de dados. O primeiro nó participa da inicialização única do cluster; os demais ingressam no cluster existente. Não cabe ao Gateway ou Agent implementar consenso ou replicação.

## 10. PostgreSQL exclusivo do CP
Armazena dados administrativos do CP e informações essenciais de recuperação. Deve possuir credenciais, backups e caminho de recuperação independentes dos clusters operacionais. Pode compartilhar máquina física, mas não banco lógico com CM, CMC ou CMD. Estratégia de alta disponibilidade e escala a definir.

## 11. WireGuard, artefatos e backups
WireGuard é dependência de infraestrutura, não serviço próprio a desenvolver. CP autoriza topologia, CM coordena, Agent aplica; chaves privadas permanecem locais. Registry/repositório distribui artefatos verificados; armazenamento externo recebe backups protegidos. Ambos devem possuir acesso e recuperação compatíveis com a inicialização da Matriz.

## 12. Limites e pendências
Os nomes dos módulos são conceituais. A incorporação de postgres-update ao Agent e a eventual retirada de componentes antigos dependem de auditoria e equivalência funcional. Não se presume que os serviços atuais já sejam horizontalmente escaláveis, compatíveis com CockroachDB ou capazes de executar todos os processos descritos.
