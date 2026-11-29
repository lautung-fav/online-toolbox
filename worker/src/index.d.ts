export interface StatsD1PreparedStatement {
  bind(...values: unknown[]): StatsD1PreparedStatement;
  run(): Promise<{ success: boolean }>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
}

export interface StatsD1Database {
  prepare(query: string): StatsD1PreparedStatement;
}

export interface StatsKVNamespace {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface StatsWorkerEnv {
  ALLOWED_ORIGIN?: string;
  DB: StatsD1Database;
  THROTTLE: StatsKVNamespace;
}

declare const worker: {
  fetch(request: Request, env: StatsWorkerEnv): Promise<Response>;
  scheduled(event: unknown, env: StatsWorkerEnv): Promise<void>;
};

export default worker;
