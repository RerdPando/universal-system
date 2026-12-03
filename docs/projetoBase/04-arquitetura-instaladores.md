# Nuvem V3 — 04. Arquitetura e processos dos instaladores

**Versão:** 0.1 | **Classificação:** documentação-base conceitual

## 1. Objetivo

Estabelecer os fundamentos dos instaladores da infraestrutura Nuvem V3. A instalação deve ser simples, automatizada, recuperável e independente da distribuição física dos serviços. Este documento complementa a base arquitetural, as responsabilidades dos serviços e os processos operacionais. Não constitui plano de implementação nem autorização para modificar o código.

## 2. Pacotes de instalação

Existem dois conjuntos independentes:

```text
Matriz/
  instaladorCP
  cp.config
Agente/
  instaladorAgente
  ai.config
```

Cada executável contém a lógica de instalação; seu arquivo de configuração contém apenas os dados necessários à inicialização. O executável do Agent é reutilizável entre VPS da mesma plataforma e arquitetura; somente o cadastro muda. Não haverá instalador individual para CM, CMC, CMD, Site Instance, Gateway ou CockroachDB.

## 3. Independência da Matriz

O ControlPlane (CP) é a autoridade central e possui PostgreSQL exclusivo. Sua instalação, inicialização, atualização, manutenção e recuperação não dependem de Agent, CM, DB Gateway, CockroachDB ou VPN operacional. A Matriz deve funcionar antes do cadastro da primeira VPS operacional.

O Agent nunca administra o CP, seu banco, suas chaves privadas ou seu mecanismo de atualização. Ambos podem compartilhar uma VPS, mas permanecem instalações independentes. A Matriz administra o ecossistema, mas não é administrada pelo ecossistema.

## 4. InstaladorCP

### 4.1 Responsabilidades

- Validar sistema operacional, arquitetura, recursos, conectividade, portas e configuração.
- Preparar dependências e PostgreSQL exclusivo local, ou validar o acesso ao PostgreSQL externo previamente provisionado.
- Gerar e proteger credenciais e identidade criptográfica da Matriz na primeira instalação.
- Aplicar migrações do CP, instalar o serviço e configurar sua supervisão e inicialização automática.
- Configurar a entrada HTTPS do CP via Caddy, respeitando configurações existentes.
- Preparar o mecanismo independente de manutenção, backup e recuperação da Matriz.
- Validar o funcionamento e disponibilizar o painel administrativo.

Não instala Agent, CM, CMC, CMD, Site Instance, DB Gateway, CockroachDB ou WireGuard operacional.

### 4.2 cp.config

Preparado pelo operador. Exemplo conceitual em INI (formato e campos ainda sujeitos à especificação):

```ini
[controlplane]
nome = FoodSystem
dominio = controlepainel.siittools.com.br
ambiente = producao

[postgresql]
modo = local
porta = 5432
banco = controlplane

[administrador]
email = admin@exemplo.com.br

[https]
automatico = true
```

Para PostgreSQL externo, serão necessários endereço, identidade do banco e acesso protegido às credenciais, sem exigir senha em texto aberto no arquivo. A instalação local gera automaticamente as credenciais. A senha inicial administrativa deve ser definida por mecanismo protegido. Não incluir chaves privadas ou tokens internos no arquivo.

### 4.3 Execução pretendida

```bash
sudo ./instaladorCP
```

O executável localiza `cp.config` em seu diretório, valida o conteúdo e apresenta erros acionáveis. O comando é uma interface proposta, não um comando já homologado.

### 4.4 Fluxo

1. Ler e validar a configuração; detectar instalação existente.
2. Verificar requisitos e integridade dos artefatos.
3. Preparar dependências, identidades e banco.
4. Aplicar migrações com controle de versão e exclusão mútua.
5. Instalar e iniciar CP e configurar HTTPS.
6. Verificar banco, saúde da aplicação, acesso administrativo e supervisão.
7. Registrar resultado e indicar endereço do painel; se houver falha, informar a etapa e permitir retomada segura.

## 5. InstaladorAgente

### 5.1 Responsabilidades

- Preparar qualquer VPS operacional, independentemente de sua finalidade.
- Instalar uma instância do Agent Universal e suas dependências básicas.
- Autenticar a Matriz e registrar a identidade da VPS diretamente no CP, inclusive antes da existência do CM.
- Obter credencial individual e chave pública confiável da Matriz.
- Configurar supervisão, inicialização automática, estado persistente e atualização local do Agent.
- Enviar inventário e estado inicial; aguardar comandos autorizados.

Não instala nem modifica a Matriz. Não escolhe os serviços operacionais durante o cadastro; estes serão atribuídos pelo painel posteriormente.

### 5.2 ai.config

Gerado pelo CP para cada cadastro de VPS, sem preenchimento manual normal. Exemplo conceitual:

```ini
[matriz]
url = https://controlepainel.siittools.com.br

[agente]
nome = VPS-001
identificador = vps-001

[registro]
token = TOKEN_TEMPORARIO_GERADO_PELO_CP
```

O token deve ser temporário, individual, vinculado ao cadastro e de uso único. O arquivo é sensível enquanto o token estiver válido: proteger permissões, transferência e armazenamento; não registrar seu conteúdo em logs. Após o vínculo, invalidar o token e proteger a credencial operacional persistente. O cadastro deve permitir recuperação segura se a comunicação falhar durante a troca de credenciais, sem duplicar identidades. Não incluir configurações de clusters, serviços, bancos ou VPN.

### 5.3 Execução pretendida

```bash
sudo ./instaladorAgente
```

O executável localiza `ai.config` em seu diretório. O comando é conceitual.

### 5.4 Fluxo

1. Validar configuração, requisitos e instalação anterior.
2. Verificar integridade dos artefatos e identidade HTTPS da Matriz, sem desabilitar validação TLS.
3. Instalar dependências e Agent.
4. Registrar a VPS e estabelecer confiança na chave pública da Matriz por canal autenticado.
5. Persistir identidade e credencial individual protegidas; invalidar o token inicial.
6. Iniciar o Agent, testar comunicação e publicar inventário.
7. Exibir a VPS no CP como disponível somente após confirmação de saúde e cadastro.

## 6. Inicialização do ecossistema

1. Operador prepara domínio, DNS e `cp.config` e executa o instaladorCP.
2. Acessa o painel do CP e cadastra as VPS operacionais.
3. CP gera um `ai.config` por cadastro; operador executa instaladorAgente em cada VPS desejada.
4. CP autoriza diretamente os Agents a preparar rede, Gateway e banco do primeiro CM e instalar o CM, respeitando dependências.
5. Após validação do CM, este assume a coordenação operacional dos Agents.
6. CP autoriza a distribuição dos demais serviços; CM coordena e Agent executa.

O caminho direto CP–Agent permanece restrito à inicialização e recuperação autorizadas, evitando dependência circular quando o CM ou seu banco estiver indisponível. Não representa um segundo orquestrador geral.

## 7. Topologias e coexistência

A instalação pode ser compacta (uma VPS) ou distribuída (múltiplas VPS), utilizando os mesmos pacotes. A Matriz isolada não precisa de Agent. Se houver serviços operacionais na VPS da Matriz, executar separadamente o instaladorAgente.

Quando coexistirem, separar usuários, permissões, diretórios, volumes, processos, credenciais e limites de recursos. O Caddy pode ser compartilhado mediante contrato de propriedade de rotas, validação e aplicação segura das configurações; a instalação ou remoção operacional não deve apagar rotas do CP. O Agent não deve possuir privilégios irrestritos capazes de alterar a Matriz. A separação física é necessária para isolamento contra falha integral do host; compartilhamento não oferece alta disponibilidade.

## 8. Segurança automatizada

| Elemento | Diretriz |
|---|---|
| APIs internas | HTTPS e tokens individuais com escopo e revogação |
| Comandos administrativos ao Agent | Uma assinatura da autoridade da Matriz, sem dupla assinatura pelo CM |
| Validação de comandos | Destino, operação autorizada, identificador, validade e proteção contra repetição |
| Chave privada da Matriz | Gerada e protegida pela Matriz; nunca entregue aos Agents |
| Chave pública da Matriz | Distribuída por canal autenticado; rotação com continuidade de confiança |
| WireGuard | Chaves privadas locais, configuração automatizada pelo Agent |
| Bancos | TLS e credenciais específicas; certificados gerenciados automaticamente |
| Artefatos | Verificação de origem, integridade e autorização antes de executar |

A operação normal não deve exigir geração, cópia, distribuição ou renovação manual de chaves. Isso não elimina a necessidade de credenciais internas, backups protegidos, revogação ou procedimentos excepcionais de recuperação de confiança. Não compartilhar um único segredo entre todos os serviços.

## 9. Ciclo de vida e atualizações

| Componente | Responsável |
|---|---|
| CP, PostgreSQL exclusivo e migrações do CP | Mecanismo próprio e independente da Matriz |
| Agent | Atualizador local do Agent |
| CM, CMC, CMD e Site Instance | Agent, sob coordenação e autorização aplicáveis |
| DB Gateway, CockroachDB, WireGuard operacional | Agent |
| Migrações dos bancos operacionais | DB Updater interno do Agent |

Os instaladores não são necessários na rotina de atualização. O mecanismo de manutenção da Matriz deve funcionar mesmo sem CP em execução e sem CM ou Agent. Atualizações de bancos distribuídos exigem coordenação, validação de compatibilidade, saúde e quórum; migrações lógicas executam uma vez por banco, não uma vez por nó. Não presumir que toda atualização de banco admite rollback.

## 10. Instalação, reparo e recuperação

- **Instalar:** criar uma nova identidade somente quando não existir instalação correspondente.
- **Reparar:** corrigir componentes preservando dados, identidade e credenciais existentes.
- **Recuperar:** restaurar estado e identidade mediante backup e autorização apropriados.
- **Desvincular Agent:** revogar acesso e remover somente componentes autorizados, preservando a Matriz e respeitando a retirada segura de nós de banco.

Reexecuções devem ser idempotentes, com etapas persistidas e bloqueio de execuções concorrentes. Nunca apagar volumes, recriar chaves ou substituir identidades automaticamente diante de erro. Operações destrutivas exigem fluxo explícito. Backups da Matriz e dados necessários à recuperação devem permanecer acessíveis independentemente do ecossistema operacional.

## 11. Verificações automáticas e homologação

Eliminar a obrigação de ensaios manuais repetitivos por instalação comum, não os testes de qualidade. O instalador verifica requisitos, integridade, dependências, configuração, saúde, comunicação, supervisão e resultado de cada etapa. Não declarar sucesso se uma verificação obrigatória falhar. Se houver necessidade técnica de reiniciar, informar e retomar com segurança.

CI e homologação devem validar instalação limpa, reexecução, falhas intermediárias, reinicialização real, atualização, recuperação, revogação, isolamento e topologias compacta e distribuída. Ensaios reais de restauração e falhas permanecem necessários em homologação e manutenção planejada. Verificar supervisão configurada não equivale a comprovar reinicialização real.

Relatório final: identificação da instalação, versão, etapas concluídas, falhas, pendências e próxima ação, sem segredos. Estados mínimos: concluído, pendente, falhou e retomável. O CP deve mostrar o estado real do Agent, não apenas o cadastro solicitado.

## 12. Limites e decisões pendentes

- Auditar os instaladores existentes, mecanismos de assinatura, atestação e recuperação antes de descontinuá-los.
- Definir formato e schema definitivos dos arquivos `.config`, versões, validação e compatibilidade.
- Definir plataformas suportadas, empacotamento nativo, uso de containers e dependências.
- Decidir entre artefatos embutidos e download autenticado durante a instalação; definir confiança inicial, publicação e verificação.
- Especificar cadastro idempotente, rotação de credenciais e recuperação da identidade da Matriz.
- Especificar manutenção independente do CP, privilégios mínimos do Agent e coexistência do Caddy.
- Validar PostgreSQL externo, requisitos de DNS, TLS, firewall e acesso ao repositório de artefatos.
- Definir critérios de homologação e migração a partir da infraestrutura existente.

## 13. Critérios arquiteturais de aceitação

A Matriz deve instalar e operar sem Agent ou CM. O Agent deve instalar sem CM, vinculando-se ao CP. A instalação de ambos na mesma VPS não deve criar dependência administrativa entre eles. A operação comum exige apenas os respectivos executáveis e arquivos de configuração, além dos pré-requisitos externos aplicáveis. A configuração operacional posterior é centralizada. Nenhum segredo precisa ser manipulado manualmente na operação normal. Falhas devem ser diagnosticáveis e retomáveis sem perda de dados. Estes são requisitos pretendidos, ainda não evidências de implementação ou homologação.
