export type ConfigProblem = 'missing' | 'invalid' | 'conflict' | 'unreadable' | 'not_allowed';

export interface ConfigIssue {
  readonly variable: string;
  readonly problem: ConfigProblem;
  /** Texto estático de orientação. Nunca contém o valor configurado. */
  readonly hint?: string;
}

/** Configuração inválida. Lista variáveis e problemas, jamais valores. */
export class ConfigError extends Error {
  readonly issues: readonly ConfigIssue[];

  constructor(issues: readonly ConfigIssue[]) {
    super(
      'Configuração inválida: ' +
        issues.map((i) => `${i.variable} (${i.problem}${i.hint ? `: ${i.hint}` : ''})`).join('; '),
    );
    this.name = 'ConfigError';
    this.issues = issues;
  }
}
