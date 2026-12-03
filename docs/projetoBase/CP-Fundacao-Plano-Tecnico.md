# ControlPlane — Plano técnico de fundação

**Projeto:** Sistema Universal / Nuvem V3  
**Versão:** 1.0  
**Escopo:** CP01, CP02 e CP03 exclusivamente.

## 1. Objetivo

Construir a fundação independente do backend do ControlPlane (CP), em três etapas pequenas e verificáveis: estrutura, conexão PostgreSQL e comunicação segura. Não implementar funcionalidades operacionais nem frontend. O plano amplo da Nuvem V3 é referência arquitetural, não uma lista de tarefas autorizadas.

## 2. Decisões e fronteiras

- Node.js LTS, TypeScript em modo estrito e Express.
- PostgreSQL exclusivo do CP, local ou remoto, sem dependência de CM, DB Gateway ou CockroachDB.
- npm com lockfile; driver `pg`; criptografia nativa `node:crypto`; Caddy como terminador HTTPS.
- Monólito simples, organizado por responsabilidade. Sem ORM, filas, microsserviços ou dependências adicionais sem justificativa e aprovação.
- Os únicos serviços do ecossistema autorizados a se comunicar com o CP são CloudManager (CM), CloudManagerClient (CMC) e CloudManagerDelivery (CMD). Cada instância tem identidade e credencial próprias.
- Não existe comunicação direta CP–Agent, inclusive para recuperação e bootstrap. O CM é responsável pelos Agents.
- O futuro frontend terá autenticação administrativa separada. Não implementar login humano, sessão administrativa, CORS permissivo ou interface gráfica agora.
- Tokens de serviço não são assinatura de comandos administrativos. A assinatura da Matriz fica para etapa futura.

## 3. Instruções de execução para a IA

1. Inspecionar o repositório, arquivos e mudanças existentes antes de editar. Não criar um segundo projeto se já houver uma raiz apropriada. Preservar trabalho alheio.
2. Executar somente a etapa explicitamente autorizada. Ao iniciar este plano, executar apenas CP01. A conclusão de uma etapa não autoriza a próxima.
3. Não criar código, rotas, tabelas ou serviços antecipando etapas futuras. Não inventar requisitos, versões, credenciais, domínios ou infraestrutura existente.
4. Se houver conflito com o código ou documentação anterior, registrar a divergência. Não alterar silenciosamente as fronteiras do CP. A proibição CP–Agent prevalece neste plano.
5. Utilizar ambientes locais/de teste autorizados. Não instalar serviços em produção, alterar firewall, emitir certificados públicos, realizar deploy ou modificar banco existente sem autorização.
6. Apresentar evidências reais: comandos executados, resultados, arquivos alterados e pendências. Não declarar sucesso com testes simulados no lugar de integrações reais.
7. Não realizar commit ou push sem solicitação. Não avançar se o gate da etapa não estiver atendido; registrar PASS, FAIL, BLOCKED ou NOT_RUN por critério.

---

## CP01 — Estruturação do projeto

**Objetivo:** definir e materializar a estrutura física e as convenções, sem código funcional ou rotas.

### Estrutura proposta

```text
ControlPlane/
├── src/
│   ├── core/
│   ├── config/
│   ├── database/
│   ├── security/
│   ├── communication/
│   ├── api/
│   ├── modules/
│   └── shared/
├── tests/
├── docs/
├── package.json
├── package-lock.json
├── tsconfig.json
├── .gitignore
├── README.md
└── CLAUDE.md
```

| Diretório | Responsabilidade futura |
|---|---|
| `core` | Inicialização e ciclo de vida |
| `config` | Carregamento e validação de configurações |
| `database` | Conexão e migrações PostgreSQL |
| `security` | Identidade e tokens de serviços |
| `communication` | Contratos de comunicação com os três gerentes |
| `api` | Adaptadores HTTP e middleware |
| `modules` | Funcionalidades de negócio futuras |
| `shared` | Utilitários realmente compartilhados |
| `tests` | Testes automatizados |
| `docs` | Decisões e instruções técnicas |

### Tarefas

- [ ] Inventariar o repositório e identificar a raiz correta do CP.
- [ ] Criar os diretórios acordados; usar `.gitkeep` apenas quando necessário para preservar diretórios vazios no Git.
- [ ] Criar ou ajustar `package.json`, com projeto privado e versões compatíveis e verificadas de Node.js LTS, TypeScript, Express e tipos necessários. Fixar versões e gerar lockfile; não instalar `pg` antes de CP02, salvo dependência já existente justificada.
- [ ] Configurar TypeScript com `strict: true`; escolher e documentar um único padrão de módulos (ESM ou CommonJS), resolução e diretório de saída coerentes com o runtime.
- [ ] Configurar `.gitignore` para dependências, artefatos de build e arquivos locais de segredos.
- [ ] Documentar responsabilidades, convenções e limites no README e CLAUDE.md. Não criar subarquiteturas adicionais.
- [ ] Validar instalação de dependências e configuração do compilador. Usar `tsc --showConfig` ou inspeção equivalente; se não houver fontes TypeScript, não apresentar build/typecheck vazio como aprovação de código.

### Fora do escopo

Nenhum arquivo TypeScript funcional, servidor Express, rota HTTP, conexão PostgreSQL, tabela, token, classe vazia ou implementação fictícia. Não criar código apenas para fazer o build passar.

### Gate CP01

- CP01-A01: diretórios e responsabilidades documentados.
- CP01-A02: manifesto, lockfile e configuração TypeScript coerentes; instalação reproduzível verificada.
- CP01-A03: nenhuma implementação funcional ou rota introduzida; nenhuma credencial registrada.

**Entrega:** árvore de arquivos, versões escolhidas, comandos executados e relatório dos três critérios. Encerrar a execução e aguardar autorização de CP02.

---

## CP02 — PostgreSQL e credenciais

**Dependência:** CP01 aprovada.  
**Objetivo:** estabelecer comunicação segura e verificável com o PostgreSQL exclusivo.

### Tarefas

- [ ] Adicionar `pg` e tipos necessários, com lockfile atualizado.
- [ ] Definir configuração mínima: host, porta, banco, usuário, referência à senha e modo TLS. Documentar variáveis de ambiente ou arquivo protegido e fornecer exemplo sem segredos reais.
- [ ] Validar configurações antes de conectar. Não registrar senha, URL com credenciais ou conteúdo de segredos em logs e erros.
- [ ] Utilizar usuário dedicado do CP sem privilégios de superusuário. Separar credencial de execução e de migração quando houver DDL; não conceder permissões desnecessárias.
- [ ] Implementar um pool de conexões por processo, limites e timeouts explícitos, consulta parametrizada quando houver parâmetros e tratamento de erros.
- [ ] Exigir TLS com validação da identidade do servidor para conexão remota; não desabilitar verificação de certificados. Conexão local via socket protegido poderá ser documentada como opção.
- [ ] Implementar verificação de conexão por consulta simples (`SELECT 1`) e encerramento seguro do pool. Falha de configuração deve interromper a inicialização; indisponibilidade deve retornar erro identificável, sem laço infinito.
- [ ] Preparar apenas o mecanismo/convenção de migrações versionadas, sem tabelas de negócio. Caso seja necessário testar migração, fazê-lo exclusivamente em banco de teste descartável.
- [ ] Executar testes com PostgreSQL real autorizado: conexão, consulta, credencial incorreta, configuração ausente, indisponibilidade e encerramento. Testar TLS remoto quando essa topologia estiver disponível.

### Fora do escopo

Sem Express ou rotas HTTP nesta etapa. Sem tabelas de VPS, Agents, clientes, serviços, tarefas ou tokens. Sem instalador, provisionamento de produção, backup automatizado ou ORM.

### Gate CP02

- CP02-A01: conexão e consulta verificadas em PostgreSQL real.
- CP02-A02: credenciais inválidas e banco indisponível falham de forma controlada.
- CP02-A03: nenhuma credencial exposta em arquivos versionados, logs ou erros; usuário de execução sem superusuário.
- CP02-A04: pool encerrado sem deixar conexões/processos pendentes; configuração TLS remota validada ou explicitamente bloqueada por falta de ambiente.
- CP02-A05: nenhuma tabela de negócio ou rota criada; testes e compilação reais registrados.

**Entrega:** módulo de conexão, exemplo de configuração, testes, instruções de execução local e relatório. Se não existir PostgreSQL real autorizado, marcar integração BLOCKED, sem simular aprovação. Encerrar e aguardar autorização de CP03.

---

## CP03 — HTTPS e tokens de serviço

**Dependência:** CP02 aprovada.  
**Objetivo:** comprovar a fundação de transporte seguro e autenticação individual, sem APIs operacionais.

### Transporte

- [ ] Inicializar servidor Express mínimo, com limites de tamanho de requisição e tratamento de erros sem exposição de detalhes internos.
- [ ] Preparar configuração Caddy para HTTPS e proxy reverso. Express deve ficar em loopback quando Caddy estiver na mesma máquina; em topologia separada, exigir canal protegido e acesso restrito ao proxy autorizado. Não confiar indiscriminadamente em cabeçalhos encaminhados.
- [ ] Validar certificado e hostname no cliente; não permitir fallback de autenticação para HTTP em texto claro. Usar certificado local confiável para homologação sem exigir domínio público.
- [ ] Criar somente `GET /api/v1/services/auth/check`, autenticada, retornando identidade/tipo do serviço e nenhum segredo. Essa rota é de homologação, não uma API operacional.

### Tokens

Modelo inicial proposto: tokens opacos, individuais e revogáveis, enviados no cabeçalho `Authorization: Bearer <token>`.

- [ ] Gerar tokens com `crypto.randomBytes(32)` (256 bits), codificados em base64url ou formato único equivalente.
- [ ] Guardar apenas hash SHA-256 do token aleatório, nunca o valor original; revelar o token apenas no momento da emissão. Não registrar cabeçalho Authorization.
- [ ] Criar migração mínima para identidades e credenciais de serviço: identificador único de instância, tipo restrito a CM/CMC/CMD, hash único, emissão, expiração e revogação. Usar timestamps UTC e validade finita configurável.
- [ ] Criar mecanismo administrativo local mínimo (CLI), restrito ao operador autorizado do ambiente, para emitir e revogar tokens. Não criar endpoint público de emissão, login, renovação automática ou gestão de operadores. Documentar substituição manual do token.
- [ ] Implementar middleware que valida formato, hash, existência, validade, revogação e identidade vinculada. A identidade vem da credencial, não de um tipo informado pelo consumidor.
- [ ] Rejeitar credenciais ausentes, inválidas, expiradas ou revogadas com `401` e resposta genérica. Se o armazenamento de credenciais estiver indisponível, negar acesso e retornar erro de indisponibilidade (`503`), sem liberar acesso por fallback.
- [ ] Rejeitar criação de qualquer identidade que não seja CM, CMC ou CMD, inclusive Agent. Não compartilhar tokens entre instâncias.
- [ ] Manter autenticação humana e administrativa futura separada da autenticação de serviços. Não aceitar token de serviço como sessão de frontend.

### Testes obrigatórios

- HTTPS real por Caddy com validação de certificado; tentativa HTTP não processa autenticação.
- Token válido para cada tipo autorizado e dois tokens independentes para instâncias do mesmo tipo.
- Token ausente, inválido, expirado e revogado; identidade proibida; tentativa de declarar outro tipo de serviço.
- Revogação efetiva após reinício, persistência dos registros e indisponibilidade PostgreSQL durante autenticação.
- Verificação de que respostas, logs e banco não armazenam tokens em texto claro, exceto a apresentação intencional única no momento da emissão.
- Build e testes das etapas anteriores sem regressão.

### Fora do escopo

Sem CM/CMC/CMD reais, Agents, cadastro de infraestrutura, Heartbeats, tarefas, assinatura administrativa, RBAC avançado, frontend, WebSocket, instaladores ou deploy. Consumidores de teste são apenas clientes HTTP de homologação.

### Gate CP03

- CP03-A01: transporte HTTPS com certificado validado e backend não exposto diretamente.
- CP03-A02: tokens individuais gerados e armazenados somente por hash; emissão e revogação locais verificadas.
- CP03-A03: autenticação aceita exclusivamente identidades autorizadas e deriva identidade da credencial.
- CP03-A04: tokens inválidos, ausentes, expirados e revogados rejeitados; falha de banco não libera acesso.
- CP03-A05: reinício preserva estado das credenciais; nenhuma exposição em logs.
- CP03-A06: somente rota mínima de teste; nenhuma comunicação direta CP–Agent; build e testes executados.

**Entrega:** servidor mínimo, configuração Caddy de referência, migração de segurança, CLI local, middleware, documentação e evidências de homologação. Encerrar a fundação; nenhuma próxima funcionalidade está autorizada por este documento.

---

## 4. Relatório obrigatório por etapa

```text
Etapa:
Arquivos criados/alterados:
Decisões e justificativas:
Comandos executados e respectivos resultados:
Critérios (ID: PASS / FAIL / BLOCKED / NOT_RUN + evidência):
Limitações e pendências:
Escopo não implementado:
Conclusão: APROVÁVEL ou NÃO APROVÁVEL
```

A aprovação final de cada etapa pertence ao responsável pelo projeto, não à IA.

## 5. Resultado esperado da fundação

Estrutura documentada, conexão PostgreSQL real e segura, HTTPS funcional e autenticação de serviços por tokens individuais. Nenhum módulo operacional ou frontend implementado. O CP permanece independente dos demais gerentes.

## 6. Decisões complementares e pendências

A stack Node.js/TypeScript/Express foi definida pelo responsável pelo projeto. `pg`, npm, tokens opacos, hash SHA-256, CLI de emissão e rota de homologação são propostas técnicas deste plano, coerentes com o escopo mínimo. Versões exatas, modo de módulos, limites do pool e validade dos tokens devem ser documentados nas respectivas etapas conforme ambiente real. Não há evidência de inspeção do repositório, execução de testes ou implantação neste documento. A recuperação do CM sem canal CP–Agent e o futuro instalador do CP permanecem fora do escopo.

## 7. Ordem inicial para execução

Leia este documento integralmente. Execute exclusivamente CP01. Não escreva código funcional nem crie rotas. Inspecione o repositório antes de alterar arquivos, respeite as fronteiras e entregue o relatório de CP01. Não execute CP02 ou CP03 até receber autorização expressa.
