import { createServer, type Server } from 'node:http';
import type { RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface RunningServer {
  readonly host: string;
  readonly port: number;
  /** Para de aceitar conexoes, deixa terminar as requisicoes em curso e fecha as ociosas. */
  close(graceMs?: number): Promise<void>;
}

/** Escuta apenas no host informado (loopback). A porta 0 escolhe uma porta livre. */
export async function listen(handler: RequestListener, host: string, port: number): Promise<RunningServer> {
  const server: Server = createServer(handler);
  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;
  server.keepAliveTimeout = 5_000;

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      resolve();
    });
  });
  const address = server.address() as AddressInfo;

  let closing: Promise<void> | undefined;
  return {
    host,
    port: address.port,
    close: (graceMs = 10_000): Promise<void> => {
      closing ??= new Promise<void>((resolve) => {
        const forced = setTimeout(() => server.closeAllConnections(), graceMs);
        forced.unref();
        server.close(() => {
          clearTimeout(forced);
          resolve();
        });
        server.closeIdleConnections();
      });
      return closing;
    },
  };
}
