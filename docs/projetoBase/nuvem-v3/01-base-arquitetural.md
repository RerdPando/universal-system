# Nuvem V3 — Base arquitetural

**Versão 0.1 | 01/12/2026 | Documento-base conceitual**

## 1. Objetivo
Estabelecer uma infraestrutura centralmente administrada, com execução distribuída e liberdade para instalar todos os componentes em uma VPS ou distribuí-los entre múltiplas VPS, inclusive de provedores distintos. A topologia é uma configuração operacional, não uma característica do código das aplicações.

## 2. Princípios fundamentais
- Um único modelo de instalação e operação, independentemente da quantidade de máquinas.
- Nenhum serviço exige que outro esteja na mesma VPS. Dependências são identificadas por endpoints e credenciais configuráveis.
- CP como autoridade administrativa; CM como coordenador operacional; Agent como executor local.
- Um Agent por VPS gerenciada. Capacidades administrativas são módulos internos, não novos serviços permanentes por padrão.
- Um código de DB Gateway, capaz de atender múltiplos destinos e de ser replicado.
- Bancos separados por responsabilidade; clusters físicos compartilháveis ou exclusivos conforme capacidade e isolamento exigidos.
- Segurança automatizada, com HTTPS, tokens individuais e assinatura dos comandos administrativos da Matriz.
- Configuração persistente e autonomia operacional durante falhas da Matriz, dentro das permissões e validades existentes.
- O CP não depende do cluster operacional do CM para iniciar ou recuperar a infraestrutura.

## 3. Visão lógica
```text
                      ControlPlane (CP)
                       PostgreSQL exclusivo
                   /          |           \
                 CM          CMC          CMD
                 |            |            |
              Agents      Instaladores   Site Instances
                 |        Atualizadores
                 |
      Caddy / WireGuard / DB Gateway / DB Nodes

 CM / CMC / CMD / aplicações autorizadas
                 | SQL + TLS
          Endpoints estáveis
                 |
          DB Gateways universais
                 |
        Clusters CockroachDB (WireGuard + TLS)
```
As ligações representam responsabilidades e comunicação lógica, não exigência de colocação física nem passagem obrigatória de todo tráfego pelo CP.

## 4. Componentes e cardinalidade
| Componente | Cardinalidade pretendida | Observação |
|---|---|---|
| CP | Uma instância ativa | Contingência a definir |
| PostgreSQL CP | Infraestrutura exclusiva | Pode estar em outra VPS |
| CM, CMC, CMD | Uma ou múltiplas instâncias de cada | Escala horizontal condicionada à validação |
| Site Instance | Zero ou múltiplas | Conforme demanda e isolamento |
| Agent | Um por VPS gerenciada | Obrigatório nas VPS gerenciadas |
| DB Gateway | Um por VPS que necessite dele, por padrão | Replicável e multidestino |
| CockroachDB | Zero ou múltiplos nós por VPS | Preferir um nó por cluster por VPS |
| Caddy | Um por VPS com entrada HTTP/HTTPS, por padrão | Não obrigatório em VPS privadas |
| WireGuard | Conforme topologia | Administrado pelo Agent |
| Registry/repositório e backup externo | Conforme infraestrutura | Dependências, não necessariamente serviços próprios |

## 5. Distribuição física
- Compacta: CP, PostgreSQL, CM, CMC, CMD, sites, Gateway e nó(s) na mesma VPS. Não há redundância física; recursos precisam ser suficientes.
- Parcial: aplicações e bancos separados conforme carga, com endpoints inalterados.
- Distribuída: aplicações replicadas, Gateways redundantes e nós em domínios de falha distintos. O CP mantém infraestrutura de dados independente.
Uma VPS pode hospedar nós de clusters diferentes, com portas, volumes e limites separados. Vários processos na mesma máquina não equivalem a alta disponibilidade física.

## 6. Modelo de dados e acesso
Banco é a unidade lógica de dados; cluster é a infraestrutura de armazenamento e consenso; nó é uma instância do motor; VPS é a máquina; Gateway é o encaminhador de conexões. CM, CMC e CMD possuem bancos e credenciais próprios. Podem compartilhar um cluster ou utilizar clusters exclusivos. A separação posterior exige migração de dados controlada, não necessariamente mudança no código.

As aplicações utilizam endpoints estáveis, por exemplo db-cm, db-cmc e db-cmd. O Gateway seleciona o destino pela configuração do endpoint/listener, não pelo conteúdo SQL. A autorização de dados é aplicada pelo motor. A conexão pode ser local ou remota, com TLS e validação de identidade. O acesso redundante precisa de mecanismo de failover efetivo; DNS sozinho não garante recuperação de conexões.

## 7. Autoridade e segurança
CP mantém a configuração desejada e autoriza operações. CM coordena a execução e coleta o estado observado. Agent aplica e reporta. A chave privada de assinatura da Matriz não é distribuída; Agents verificam com a chave pública confiável. Tokens são individuais, limitados e revogáveis. O CM pode coordenar rotação, sem substituir unilateralmente a raiz de confiança. A rede WireGuard usa chaves privadas locais e distribuição central das informações públicas.

## 8. Limites desta base
Não define APIs, schemas, portas, versões, dimensionamento, SLA, RPO/RTO, licenças ou estratégia definitiva de migração. A compatibilidade com CockroachDB e o reaproveitamento dos componentes existentes não foram auditados. Uma instância ativa de CP representa risco administrativo; contingência e recuperação precisam ser projetadas. A capacidade de operar múltiplas instâncias de cada aplicação deve ser demonstrada. Não há autorização de implantação ou alteração de código neste documento.
