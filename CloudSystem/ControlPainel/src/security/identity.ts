/** Unicos tipos de servico autorizados a falar com o CP. Agent nunca aparece aqui. */
export const SERVICE_TYPES = ['CM', 'CMC', 'CMD'] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];

export function isServiceType(value: unknown): value is ServiceType {
  return typeof value === 'string' && (SERVICE_TYPES as readonly string[]).includes(value);
}

/** Mesmo formato exigido pelo CHECK do banco. */
const INSTANCE_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/;

export function isInstanceId(value: unknown): value is string {
  return typeof value === 'string' && INSTANCE_ID.test(value);
}

/** Identidade derivada da credencial apresentada, nunca de dados informados pelo cliente. */
export interface ServiceIdentity {
  readonly instanceId: string;
  readonly serviceType: ServiceType;
}
