import { inspect } from 'node:util';

/**
 * Envolve um valor sensível para que ele não vaze por log, JSON, template string
 * ou util.inspect. O valor só sai por reveal(), chamado no ponto de uso.
 */
export class Secret {
  readonly #value: string;

  constructor(value: string) {
    this.#value = value;
  }

  reveal(): string {
    return this.#value;
  }

  toString(): string {
    return '[REDACTED]';
  }

  toJSON(): string {
    return '[REDACTED]';
  }

  [inspect.custom](): string {
    return '[REDACTED]';
  }
}
