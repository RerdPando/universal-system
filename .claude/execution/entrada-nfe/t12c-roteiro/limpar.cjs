process.env.DB_NAME_TESTE = 'restaurante_teste_entrada_t12c';
const SRC = 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src';
const { NOMES_PERMITIDOS_TESTE } = require(SRC + '/testes/ambiente');
const { apagarBanco } = require('C:/rerd/foodsystem/foodsystem/packages/banco/src/index.ts');
const { configuracaoServidor } = require(SRC + '/banco/conexao');
(async () => { for (const n of ['restaurante_teste_entrada_t12c', 'restaurante_teste_entrada_t12c_fiscal']) { await apagarBanco(n, { servidor: configuracaoServidor(), nomesPermitidos: NOMES_PERMITIDOS_TESTE }); console.log('apagado', n); } process.exit(0); })().catch((e) => { console.error(e.message); process.exit(1); });
