import * as L from './api.mjs';
const cf = await L.conf(18);
for (const i of cf.itens.filter((x) => x.numero_item >= 24)) console.log(i.numero_item, i.origem_vinculo, i.item_id, i.fator_conversao, i.codigo_produto ?? '');
console.log('paginas?', Object.keys(cf).join(','));
