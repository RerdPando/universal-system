# ControlPlane — Plano técnico de autoatualização

**Projeto:** Sistema Universal / Nuvem V3  
**Escopo:** CP04, CP05 e CP06 — exclusivamente atualização da imagem do backend CP.  
**Dependência:** CP01–CP03 do `CP-Fundacao-Plano-Tecnico.md` homologadas.

## 1. Objetivo e limites

Publicar imagens Docker do CP a partir de versões aprovadas no Git e permitir que a VPS atualize o próprio CP, com validação e retorno à versão anterior quando seguro. Git guarda código; o pipeline publica imagens em um Container Registry. A VPS não compila código nem executa `git pull` em produção.

Preservar Node.js, TypeScript, Express, PostgreSQL exclusivo e Caddy. CP continua independente de CM, CMC, CMD e Agents. Nenhum canal CP–Agent será criado. Este plano não altera autenticação dos serviços nem cria APIs operacionais ou frontend. Não atualiza PostgreSQL, Caddy, sistema operacional, CM, CMC, CMD, Agents ou outros containers. Não implementar instalador completo, orquestrador, alta disponibilidade ou atualizador genérico.

## 2. Modelo mínimo

```text
Git (release aprovada) -> CI (testes + build) -> Registry (imagem CP)
                                                    |
                                     CP-Updater local (pull HTTPS)
                                                    |
                                         container CP exclusivamente
                                                    |
                                         PostgreSQL independente
```

Proposta: Docker Compose para execução do CP e um script local `CP-Updater` executado por systemd timer em Linux. Não é microserviço, não possui API HTTP, não recebe comandos remotos e não depende do processo Node.js. Pode ser executado manualmente pelo operador. O CP não recebe acesso ao socket Docker. O updater tem privilégio local suficiente para administrar Docker e deve ser tratado como componente privilegiado; limitar acesso aos seus arquivos e não aceitar entradas arbitrárias.

Se o Git estiver no GitHub, GitHub Actions e GHCR são opções propostas; confirmar provedor e registry real antes de implementar. Não inventar organização, domínio, arquitetura de CPU ou credenciais. Utilizar uma única fonte aprovada, canal estável e imagens identificadas por digest `sha256`, não `latest` como identidade de implantação. Uma tag de versão é apenas identificação humana. Publicação e implantação são operações distintas.

## 3. Regras de execução para a IA

- Inspecionar repositório, fundação, infraestrutura e alterações existentes antes de editar. Reutilizar configurações reais, não duplicar projetos. Se CP01–CP03 não estiverem aprovadas, registrar bloqueio.
- Executar apenas uma etapa autorizada. Não avançar automaticamente. Não criar recursos de produção, publicar imagens, modificar VPS, fazer commit/push ou ativar timer real sem autorização expressa.
- Testar em ambiente descartável autorizado. Não usar dados reais, credenciais reais em exemplos ou logs; não substituir testes Docker/PostgreSQL por mocks como evidência de integração.
- Não adicionar dependências sem necessidade. Se as propostas forem incompatíveis com a infraestrutura existente, registrar decisão e aguardar aprovação antes de trocar arquitetura.
- Manter atualização automática desativada por padrão até homologação e autorização do operador. Não confundir release publicada com autorização para implantação de produção.

---

## CP04 — Imagem Docker e publicação pelo Git

**Objetivo:** produzir uma imagem reproduzível do CP e disponibilizá-la em registry autorizado. Não implementar atualizador nesta etapa.

### Tarefas

1. Inventariar scripts de build/start/test, lockfile, versões de Node e ambiente alvo. Criar Dockerfile multi-stage, usando versão suportada e base fixada; `npm ci`, compilação TypeScript, dependências de produção e execução com usuário não root. Não incluir tokens, arquivos de configuração privados, `.git`, banco ou credenciais na imagem. Adicionar `.dockerignore`.
2. Criar/ajustar Compose de referência para apenas o serviço CP, com configuração externa e acesso ao PostgreSQL já existente. Não introduzir PostgreSQL ou Caddy como alvos de atualização. Manter interface interna, conforme CP03, e encerramento gracioso do servidor/pool. Não expor o backend diretamente.
3. Definir versão da aplicação, commit de origem e digest da imagem. Gerar metadados de release (versão, commit, digest, arquitetura, compatibilidade de configuração/schema, indicação de migrações). Não declarar compatibilidade não verificada. Não usar `latest` para decidir o que executar.
4. Configurar pipeline do provedor Git real: build, testes, build Docker, teste de inicialização e publicação somente de release autorizada (tag protegida ou fluxo manual aprovado). Push comum ou PR não deve publicar no canal estável. Credencial CI com permissão de escrita restrita ao pacote CP; credencial VPS somente leitura, independentes dos tokens CP03. Proteger branches/tags e permissões do workflow.
5. Assinar manifesto/imagem com mecanismo de assinatura OCI verificável (proposta: Cosign, identidade de pipeline confiável). Documentar como a VPS fixa a identidade/chave confiável fora da imagem e valida versão/digest/assinatura. Não aceitar assinatura de identidade arbitrária ou manifesto sem assinatura. Se provedor não permitir, registrar bloqueio; não desabilitar verificação.
6. Disponibilizar apenas release estável aprovada por manifesto/ponto de descoberta autenticado, contendo referência imutável do CP. Publicação automática em ambiente real depende de autorização. Validar pull pelo digest e a assinatura em ambiente autorizado.

### Gate CP04
- CP04-A01: imagem buildada, inicia e encerra corretamente com PostgreSQL de teste real; não root e sem segredos incorporados.
- CP04-A02: identidade de versão/commit/digest registrada; testes do pipeline executados, release de teste publicada e obtida por digest em registry autorizado (ou BLOCKED se indisponível).
- CP04-A03: imagem/manifestações assinadas verificáveis, rejeição de identidade/digest incorretos; canal estável restrito a releases aprovadas.
- CP04-A04: nenhuma atualização automática, mudança em outros serviços ou regressão da fundação.

**Entrega:** Dockerfile, .dockerignore, Compose de referência, workflow, contrato de release e evidências. Encerrar a etapa.

---

## CP05 — Atualizador local exclusivo do CP

**Dependência:** CP04 aprovada.  
**Objetivo:** trocar a imagem do CP de forma controlada, inicialmente por comando manual.

### Arquivos propostos (adaptar à estrutura existente)

```text
deploy/
  compose.yaml
  cp-updater.sh
  cp-updater.config.example
  systemd/  # somente na CP06
```

Configuração do updater: registry/repositório CP permitido, fonte de manifesto estável, identidade de assinatura confiável, projeto/serviço Compose CP fixos, diretório de estado protegido, timeouts, modo automático desligado. Segredos ficam fora do Git, da imagem e dos logs; credencial do registry de leitura apenas, com permissões de arquivo restritas. Não passar segredos na linha de comando. Não adicionar opções para escolher serviços ou comandos arbitrários.

### Fluxo obrigatório

1. Obter trava local exclusiva (por exemplo `flock`), impedindo concorrência entre timer e execução manual. Ler estado persistente e reconciliar tentativa interrompida antes de iniciar nova.
2. Buscar manifesto aprovado por HTTPS com certificado validado, timeout e falha fechada. Validar assinatura, origem permitida, digest, arquitetura, versão e compatibilidade declarada. Rejeitar versões antigas, conflitantes, não aprovadas ou já aplicadas. Não confiar em tags mutáveis. Estado local registra versão aceita; downgrade manual é operação distinta e autorizada.
3. Verificar espaço em disco, Docker, configuração, PostgreSQL acessível e saúde atual. Se CP atual estiver indisponível, não mascarar o incidente; bloquear atualização normal e permitir recuperação manual da última imagem conhecida. Não substituir uma versão saudável se registry estiver indisponível.
4. Baixar nova imagem por digest e verificar integridade/autenticidade antes de interromper o CP. Guardar digest anterior confirmado e impedir remoção dessa imagem durante a janela de recuperação. Não executar prune global.
5. Validar configuração candidata e compatibilidade com schema atual. Nesta versão aceitar apenas releases sem migração de schema e sem mudança incompatível de configuração. Não executar DDL automático no startup; falha ou compatibilidade desconhecida bloqueia atualização.
6. Gravar estado durável antes da troca (versão atual, candidata, tentativa, fase e horário). Substituir somente serviço CP do projeto Compose fixado, sem iniciar dependências (`--no-deps`), sem `compose down`, sem remover volumes, sem atualizar outros serviços. Usar referência por digest, nunca tag mutável. Preservar configuração, credenciais e PostgreSQL.
7. Validar saúde em janela limitada: container em execução, versão/digest esperado, inicialização Express, consulta PostgreSQL e teste de disponibilidade. Permitir rota técnica mínima de readiness interna se necessária, sem expor detalhes, sem modificar contrato de autenticação CP03. Comprovar comunicação via Caddy/HTTPS com teste autorizado; usar credencial de teste protegida somente onde necessário, sem inventar identidade de serviço. Sem APIs de atualização públicas.
8. Se saudável, persistir nova versão como confirmada. Se falhar, executar rollback somente da imagem CP para digest anterior e validar novamente. Se rollback falhar, registrar falha crítica, não entrar em loop, não restaurar banco automaticamente e exigir intervenção. Em interrupção/reboot, reconciliar digest ativo e estado antes de qualquer nova troca; retomar validação ou rollback seguro, nunca presumir sucesso.

### Persistência e proteção

Estado local atômico e protegido, independente do PostgreSQL do CP, com fases `idle`, `downloaded`, `switching`, `validating`, `confirmed`, `rolling_back`, `failed`. Registrar horário, versão, digest e resultado, sem tokens ou segredos. Manter histórico limitado e ao menos imagem atual e última versão confirmada anterior. Persistir falha de uma candidata para impedir tentativas infinitas; nova versão ou intervenção explícita permite reavaliar.

### Gate CP05
- CP05-A01: atualização manual de duas imagens reais CP em ambiente descartável, com digest e saúde comprovados.
- CP05-A02: configuração, dados PostgreSQL e hashes de credenciais preservados; outros containers e serviços inalterados.
- CP05-A03: rejeição de imagem não assinada, digest divergente, versão incompatível, downgrade automático e release já instalada.
- CP05-A04: imagem inválida, falha de inicialização ou readiness causam rollback validado; falha dupla bloqueia novas tentativas.
- CP05-A05: falhas de rede, falta de espaço, concorrência e interrupção durante troca são testadas; estado se reconcilia após restart.
- CP05-A06: CP sem socket Docker; updater sem API, sem comunicação com Agents/gerentes e sem mecanismo de atualização genérico.

**Entrega:** script, configuração de exemplo, testes, documentação de atualização manual/rollback e relatório. Não habilitar timer.

---

## CP06 — Automatização e homologação

**Dependência:** CP05 aprovada.  
**Objetivo:** automatizar o mesmo fluxo manual já homologado, sem ampliar seu escopo.

1. Criar unit systemd oneshot e timer em Linux, com intervalo configurável (proposta inicial 15 minutos), timeout e logs locais via journald. Executar sob identidade local dedicada quando viável, reconhecendo privilégio efetivo do acesso ao Docker. Não criar daemon HTTP. Se Linux/systemd não corresponder ao ambiente, documentar alternativa local antes de implementar.
2. Disponibilizar modo de verificação sem alterações, comando manual de atualização, pausa/desativação e consulta do estado. Atualização automática só habilitada explicitamente pelo operador, com canal estável e janela de manutenção configurável. Não iniciar timer em produção nesta etapa.
3. Tratar release inexistente, registry fora, erro de autenticação e candidato rejeitado sem alterar CP atual. Limitar repetição e aplicar intervalo de espera. Não bloquear inicialização normal do CP se o updater estiver fora.
4. Testar timer real, concorrência com execução manual, restart da VPS em ambiente descartável ou reinício equivalente claramente identificado, falha do CP durante atualização e rollback. Testar pausa e retomada. Medir indisponibilidade observada; uma instância ativa implica janela de indisponibilidade, sem promessa de zero downtime.
5. Documentar operação: publicar release aprovada, consultar versão e digest, habilitar/desabilitar, acompanhar logs, recuperar manualmente, renovar credencial do registry e lidar com falha crítica. Documentar limites das migrações; qualquer futura atualização com DDL exige plano próprio com backup/restore ensaiado e compatibilidade de rollback.

### Gate CP06
- CP06-A01: timer executa fluxo real sem depender do CP; duas releases de teste demonstram detecção e atualização automática.
- CP06-A02: desativação impede novas trocas; falha de registry não interrompe CP; lock impede sobreposição.
- CP06-A03: rollback/reconciliação comprovados, falha crítica não gera loop; tempo de indisponibilidade registrado.
- CP06-A04: fundação CP01–CP03 sem regressão; dados, tokens, configuração e serviços externos preservados.
- CP06-A05: runbook entregue, automação de produção desativada até aprovação explícita; evidências reais e bloqueios identificados.

**Entrega:** timer/serviço local, testes completos, runbook, relatório de homologação. Encerrar execução. Não implantar nem ativar produção sem autorização.

## 4. Relatório obrigatório por etapa

```text
Etapa:
Arquivos alterados:
Decisões tomadas e justificativas:
Comandos e resultados (sem segredos):
Critérios: PASS / FAIL / BLOCKED / NOT_RUN + evidência
Ambiente real utilizado:
Versões e digests testados:
Limitações, riscos e pendências:
Conclusão: APROVÁVEL / NÃO APROVÁVEL
```

Não declarar publicação, assinatura, deploy, timer, TLS, rollback ou integração real comprovados quando apenas configurados ou simulados. A aprovação é do responsável pelo projeto.

## 5. Decisões e pendências

O plano foi elaborado com a fundação CP01–CP03 e a determinação de exclusividade de atualização do CP. Docker/Compose, script local, Linux/systemd, registry OCI e assinatura de release são propostas técnicas; GitHub Actions/GHCR são opções condicionais, não infraestrutura confirmada. Repositório e VPS não inspecionados. A atualização preserva o banco; não autoriza migrações automáticas nem rollback de dados. O updater não se autoatualiza nesta versão: sua manutenção é administrativa separada. Nenhum código ou teste foi executado neste planejamento.

## 6. Instrução inicial para o Claude

Leia este plano e o plano de fundação. Confirme com evidências se CP01–CP03 estão homologadas. Execute exclusivamente CP04 se autorizado. Inspecione o repositório antes de modificar. Não implemente o updater, timer, deploy, APIs de atualização, Agent ou atualização de outros componentes. Não publique imagens reais nem faça commit/push sem autorização. Apresente relatório de CP04 e encerre; não avance sem aprovação.
