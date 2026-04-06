declare module "better-sqlite3" {
  export interface RunResult {
    changes: number;
    lastInsertRowid: number;
  }

  export interface Statement<Params extends unknown[] = unknown[], Row = Record<string, unknown>> {
    run(...params: Params): RunResult;
    get(...params: Params): Row | undefined;
    all(...params: Params): Row[];
  }

  export default class Database {
    constructor(filename: string);
    pragma(source: string): unknown;
    exec(sql: string): unknown;
    prepare<Params extends unknown[] = unknown[], Row = Record<string, unknown>>(sql: string): Statement<Params, Row>;
    transaction<T extends (...args: any[]) => any>(fn: T): T;
    close(): void;
  }
}
