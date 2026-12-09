export interface AppConfig {
  port: number;
  host: string;
  apiToken: string;
  firebaseDatabaseUrl?: string;
  firebaseServiceAccountPath?: string;
  firebaseServiceAccountJson?: string;
  catalogCacheTtlMs: number;
  lostDemandFilePath?: string;
  logLevel: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const port = Number(env.PORT ?? 3001);
  const cacheTtl = Number(env.CATALOG_CACHE_TTL_MS ?? 30_000);

  return {
    port: Number.isFinite(port) && port > 0 ? port : 3001,
    host: env.HOST ?? "0.0.0.0",
    apiToken: (env.CALVIN_API_TOKEN ?? "").trim(),
    firebaseDatabaseUrl: env.FIREBASE_DATABASE_URL?.trim() || undefined,
    firebaseServiceAccountPath:
      env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim() || undefined,
    firebaseServiceAccountJson:
      env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim() || undefined,
    catalogCacheTtlMs:
      Number.isFinite(cacheTtl) && cacheTtl >= 0 ? cacheTtl : 30_000,
    lostDemandFilePath: env.LOST_DEMAND_FILE_PATH?.trim() || undefined,
    logLevel: env.LOG_LEVEL?.trim() || "info",
  };
}
