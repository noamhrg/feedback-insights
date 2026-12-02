import type BetterSqlite3 from 'better-sqlite3';
import type { Database } from './openDatabase.js';

// SQL text that is known to be static. Values must reach the database as bound parameters
// (`@name`), never by building the SQL string, which is what makes injection possible.
export type TrustedSql = string & { readonly __brand: 'TrustedSql' };

type NamedParameters = Record<string, unknown>;

// Typing the interpolated values as `never` makes `${...}` a compile error, so the only way to
// obtain TrustedSql is a fully static string.
export const sql = (strings: TemplateStringsArray, ...noInterpolation: never[]): TrustedSql => {
  if (noInterpolation.length > 0) {
    throw new Error('SQL must not interpolate values; use bound parameters instead');
  }
  return strings.join('') as TrustedSql;
};

// The single gate to the database: it accepts only TrustedSql, so hand-built SQL cannot compile.
export const prepare = <Row = unknown>(
  database: Database,
  query: TrustedSql,
): BetterSqlite3.Statement<NamedParameters, Row> => database.prepare<NamedParameters, Row>(query);
