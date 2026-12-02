import type BetterSqlite3 from 'better-sqlite3';

export type Database = BetterSqlite3.Database;

export type RunResult = BetterSqlite3.RunResult;

export type IdRow = { id: string };

export type NamedParameters = Record<string, unknown>;

export type Statement<Row> = BetterSqlite3.Statement<NamedParameters, Row>;

// SQL text that is known to be static. Only the `sql` tag can produce it, which is what keeps
// values out of the SQL string and inside bound parameters.
export type TrustedSql = string & { readonly __brand: 'TrustedSql' };
