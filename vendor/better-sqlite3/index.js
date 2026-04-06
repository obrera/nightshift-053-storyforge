import { DatabaseSync } from "node:sqlite";

class Statement {
  constructor(statement) {
    this.statement = statement;
  }

  run(...params) {
    const result = this.statement.run(...params);
    return {
      changes: Number(result.changes ?? 0),
      lastInsertRowid: Number(result.lastInsertRowid ?? 0)
    };
  }

  get(...params) {
    return this.statement.get(...params);
  }

  all(...params) {
    return this.statement.all(...params);
  }
}

export default class Database {
  constructor(filename) {
    this.db = new DatabaseSync(filename);
  }

  pragma(source) {
    return this.db.exec(`PRAGMA ${source}`);
  }

  exec(sql) {
    return this.db.exec(sql);
  }

  prepare(sql) {
    return new Statement(this.db.prepare(sql));
  }

  transaction(fn) {
    return (...args) => {
      this.db.exec("BEGIN");
      try {
        const value = fn(...args);
        this.db.exec("COMMIT");
        return value;
      } catch (error) {
        this.db.exec("ROLLBACK");
        throw error;
      }
    };
  }

  close() {
    this.db.close();
  }
}
