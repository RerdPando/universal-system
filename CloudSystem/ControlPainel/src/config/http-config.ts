import { ConfigError, type ConfigIssue } from './errors.js';

export interface HttpConfig {
  /** Sempre loopback: o backend nunca e exposto diretamente; o Caddy e o unico caminho. */
  readonly host: string;
  readonly port: number;
  readonly bodyLimitBytes: number;
  /** Valor para o "trust proxy" do Express: somente o proxy local autorizado. */
  readonly trustedProxy: string;
}

export interface TokenConfig {
  /** Validade padrao das credenciais emitidas, em dias. */
  readonly ttlDays: number;
}

const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost']);

function reader(env: NodeJS.ProcessEnv): {
  issues: ConfigIssue[];
  integer: (name: string, def: number, min: number, max: number) => number;
  raw: (name: string) => string | undefined;
} {
  const issues: ConfigIssue[] = [];
  const raw = (name: string): string | undefined => {
    const v = env[name]?.trim();
    return v === undefined || v === '' ? undefined : v;
  };
  const integer = (name: string, def: number, min: number, max: number): number => {
    const v = raw(name);
    if (v === undefined) return def;
    if (!/^\d+$/.test(v)) {
      issues.push({ variable: name, problem: 'invalid', hint: 'inteiro positivo esperado' });
      return def;
    }
    const n = Number(v);
    if (n < min || n > max) {
      issues.push({ variable: name, problem: 'invalid', hint: `valor fora do intervalo ${min}-${max}` });
      return def;
    }
    return n;
  };
  return { issues, integer, raw };
}

/**
 * Servidor HTTP interno (atras do Caddy). Variaveis: HTTP_HOST (padrao 127.0.0.1, somente loopback),
 * HTTP_PORT (3010), HTTP_BODY_LIMIT_BYTES (16384), HTTP_TRUSTED_PROXY (loopback).
 */
export function loadHttpConfig(env: NodeJS.ProcessEnv): HttpConfig {
  const { issues, integer, raw } = reader(env);

  const host = raw('HTTP_HOST') ?? '127.0.0.1';
  if (!LOOPBACK.has(host.toLowerCase())) {
    issues.push({
      variable: 'HTTP_HOST',
      problem: 'not_allowed',
      hint: 'o backend so escuta em loopback; exponha apenas pelo Caddy',
    });
  }
  const port = integer('HTTP_PORT', 3010, 1, 65535);
  const bodyLimitBytes = integer('HTTP_BODY_LIMIT_BYTES', 16_384, 1_024, 1_048_576);

  // Aceita 'loopback' ou um IP/CIDR unico; nunca 'true' (confiaria em qualquer cabecalho encaminhado).
  const trustedProxy = raw('HTTP_TRUSTED_PROXY') ?? 'loopback';
  if (!/^(loopback|[0-9a-fA-F:.]+(\/\d{1,3})?)$/.test(trustedProxy)) {
    issues.push({
      variable: 'HTTP_TRUSTED_PROXY',
      problem: 'invalid',
      hint: "use 'loopback' ou um IP/CIDR do proxy autorizado",
    });
  }

  if (issues.length > 0) throw new ConfigError(issues);
  return { host, port, bodyLimitBytes, trustedProxy };
}

/** Validade das credenciais: CP_TOKEN_TTL_DAYS (padrao 90, de 1 a 365). */
export function loadTokenConfig(env: NodeJS.ProcessEnv): TokenConfig {
  const { issues, integer } = reader(env);
  const ttlDays = integer('CP_TOKEN_TTL_DAYS', 90, 1, 365);
  if (issues.length > 0) throw new ConfigError(issues);
  return { ttlDays };
}
