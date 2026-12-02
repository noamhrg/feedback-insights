// The subset of a structured logger the app needs. Fastify's pino logger satisfies it.
type LogMethod = (context: object, message: string) => void;

export type Logger = { info: LogMethod; warn: LogMethod; error: LogMethod };
