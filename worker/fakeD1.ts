// Small in-memory D1 stand-in for tests. It mirrors the three statements used in worker/limits.ts.
export class FakeD1 {
  usage = new Map<string, number>();
  devices = new Set<string>();
  failNext = false;
  statements: string[] = [];

  prepare(sql: string) {
    this.statements.push(sql);
    const db = this;
    let args: unknown[] = [];
    const stmt = {
      bind(...values: unknown[]) {
        args = values;
        return stmt;
      },
      async run() {
        if (db.failNext) {
          db.failNext = false;
          throw new Error("d1 down");
        }
        if (sql.startsWith("INSERT INTO devices")) {
          db.devices.add(String(args[0]));
        }
        if (sql.startsWith("INSERT INTO usage") && sql.includes("'agent'")) {
          const key = `${String(args[0])}|agent|${String(args[1])}`;
          db.usage.set(key, (db.usage.get(key) ?? 0) + 1);
        }
        if (sql.startsWith("DELETE FROM usage")) {
          for (const key of Array.from(db.usage.keys())) {
            const [day, scope] = key.split("|");
            if (scope === "agent" && day < String(args[0])) db.usage.delete(key);
          }
        }
        return { success: true };
      },
      async first<T>(): Promise<T | null> {
        if (db.failNext) {
          db.failNext = false;
          throw new Error("d1 down");
        }
        if (sql.startsWith("INSERT INTO usage")) {
          const day = String(args[0]);
          let scope = "global";
          let id = "all";
          let limit = Number(args[1]);
          if (sql.includes("'device'") || sql.includes("'ip'")) {
            scope = sql.includes("'device'") ? "device" : "ip";
            id = String(args[1]);
            limit = Number(args[2]);
          } else if (sql.includes("'backup'")) {
            scope = "backup";
            id = "qwen";
            limit = Number(args[1]);
          } else if (sql.includes("'agent'")) {
            scope = "agent";
            id = String(args[1]);
            const key = `${day}|${scope}|${id}`;
            db.usage.set(key, (db.usage.get(key) ?? 0) + 1);
            return { count: db.usage.get(key)! } as T;
          }
          const key = `${day}|${scope}|${id}`;
          const current = db.usage.get(key) ?? 0;
          if (current >= limit) return null;
          db.usage.set(key, current + 1);
          return { count: current + 1 } as T;
        }
        return null;
      },
    };
    return stmt;
  }

  asD1(): D1Database {
    return this as unknown as D1Database;
  }
}
