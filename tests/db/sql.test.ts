import { describe, expect, expectTypeOf, it } from 'vitest';
import { prepare, sql } from '../../src/db/sql.js';
import type { TrustedSql } from '../../src/types/database.js';

describe('sql', () => {
  it('returns static SQL text unchanged', () => {
    expect(sql`SELECT * FROM feedback WHERE id = @id`).toBe(
      'SELECT * FROM feedback WHERE id = @id',
    );
  });

  it('refuses interpolated values at compile time and at runtime', () => {
    const userInput = "x' OR '1'='1";

    // @ts-expect-error interpolating a value into SQL must not compile
    expect(() => sql`SELECT * FROM feedback WHERE id = '${userInput}'`).toThrow(/bound parameters/);
  });
});

describe('prepare', () => {
  it('accepts only TrustedSql, never a plain string', () => {
    expectTypeOf(prepare).parameter(1).toEqualTypeOf<TrustedSql>();
    expectTypeOf<string>().not.toExtend<TrustedSql>();
  });
});
