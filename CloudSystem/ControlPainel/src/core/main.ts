import { ConfigError } from '../config/errors.js';
import { DatabaseError } from '../database/errors.js';
import { startControlPlane, type ControlPlane } from './bootstrap.js';

/**
 * Uso: node --env-file=.env dist/src/core/main.js
 * Codigos de saida: 0 encerrado por sinal · 1 erro inesperado · 2 configuracao invalida · 3 banco indisponivel.
 * Nenhuma saida contem credenciais nem cabecalhos de requisicao.
 */
async function main(): Promise<number> {
  let cp: ControlPlane;
  try {
    cp = await startControlPlane(process.env);
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      return 2;
    }
    if (error instanceof DatabaseError) {
      console.error(`${error.code}: ${error.message}`);
      return 3;
    }
    console.error('Erro inesperado na inicializacao');
    return 1;
  }

  console.log(`[cp] escutando em ${cp.server.host}:${cp.server.port}`);

  return await new Promise<number>((resolve) => {
    let shuttingDown = false;
    const shutdown = (signal: string): void => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log(`[cp] ${signal} recebido, encerrando`);
      cp.stop().then(
        () => resolve(0),
        () => resolve(1),
      );
    };
    process.once('SIGTERM', () => shutdown('SIGTERM'));
    process.once('SIGINT', () => shutdown('SIGINT'));
  });
}

process.exitCode = await main();
