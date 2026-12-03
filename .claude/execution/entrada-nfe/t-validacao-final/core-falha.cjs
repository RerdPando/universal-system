// Liga/desliga a falha de entrega ao Core NO BANCO ISOLADO (restaurante_teste_entrada_fv): uma CHECK que rejeita todo
// registro novo em core_inbox (a mesma tecnica de integracao-entrada.test.ts). Uso (em apps/restaurant/server): npx tsx core-falha.cjs quebrar|consertar
if (process.env.DB_NAME_TESTE !== 'restaurante_teste_entrada_fv') throw new Error('so no banco isolado restaurante_teste_entrada_fv');
const SRC = 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src';
require(SRC + '/testes/ambiente');
const conexao = require(SRC + '/banco/conexao').default;
(async () => {
  if (process.argv[2] === 'quebrar') await conexao.query('ALTER TABLE core_inbox ADD CONSTRAINT ck_teste_core_fora CHECK (false) NOT VALID');
  else if (process.argv[2] === 'consertar') await conexao.query('ALTER TABLE core_inbox DROP CONSTRAINT IF EXISTS ck_teste_core_fora');
  else throw new Error('quebrar|consertar');
  console.log('ok', process.argv[2]);
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
