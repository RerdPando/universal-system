# Dados pessoais na nuvem do site (inventário técnico, 16/11/2026)

Não é parecer jurídico e **não declara conformidade com a LGPD**. Lista o que o código faz (conferido por leitura e testes)
e o que depende de decisão da empresa/jurídico. Pasta: `apps/cloud/site-instance/src`.

## O que o código faz hoje
| Dado | Onde | Controles encontrados no código |
|---|---|---|
| Mensagens de formulário (nome, e-mail, telefone, texto) | `formularios/` | conteúdo cifrado (chave mestra versionada, recifragem testada); consentimento com a versão da política; retenção por formulário com expurgo; pedido de titular (`caixa.servico.ts#titular`): exportar ou apagar por e-mail/telefone |
| Newsletter | `formularios/newsletter.servico.ts` | confirmação por e-mail; descadastro; expurgo diário de quem saiu há 30 dias e de quem nunca confirmou; provas do consentimento guardadas |
| Reservas | `reservas/` | e-mails por mudança de estado; acompanhamento por token |
| Avaliações | `avaliacoes/` | só de pedido verificado; telefone guardado como hash; oculta sai no expurgo após 90 dias; `avaliacoesDoTitular` |
| Push (inscrições) | `push/` | consentimento do navegador; validade máxima de 100 dias; tetos de inscrição; colunas cifradas e vinculadas à linha |
| Avise-me | `avise-me/` | e-mail em HMAC por site (formato antigo ainda legível); conteúdo sai ao encerrar; expurgo; vence em 30 dias; opt-out por link no e-mail |
| Geocodificação da entrega | `entrega/` | cache por hash do endereço; expurgo (`expurgarGeocodificacao`); aviso no checkout de que o endereço vai a um serviço de mapas |
| E-mail (fila) | `email/` | registros sem o conteúdo pessoal; fila encerrada expurgada em 30 dias |

## O que depende de decisão da empresa (não resolvido por código)
1. Base legal de cada tratamento e política de privacidade publicada por loja (o sistema guarda a *versão*, não o texto jurídico).
2. Papéis: a loja é controladora e o FoodSystem operador? Contrato/aditivo de operador e lista de suboperadores (hospedagem, SMTP da loja, serviço de geocodificação, serviço de push do navegador).
3. Prazos de retenção finais (os atuais são padrões técnicos: 30/90/100 dias).
4. RIPD/DPIA, encarregado (DPO) e canal do titular com prazo de resposta.
5. Transferência internacional (provedor de geocodificação e de push podem estar fora do Brasil).
6. Backup: o backup físico contém esses dados; prazo de retenção dos backups e do apagamento neles não foi definido.
7. Linhas de push gravadas antes da cifra vinculada seguem no formato antigo (legíveis); reembrulhar é operação em banco real, não executada.

## Não verificado
Nada foi testado com dado real, com o provedor de push real nem com SMTP real. A exportação/apagamento do titular foi coberta só por testes automatizados.
