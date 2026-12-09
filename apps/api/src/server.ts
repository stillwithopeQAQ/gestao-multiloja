import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import type { CatalogRepository } from "./repositories/catalog-repository.js";
import { FirebaseRtdbRepository } from "./repositories/firebase-rtdb-repository.js";
import { InMemoryCatalogRepository } from "./repositories/in-memory-catalog-repository.js";

function createRepository(config: ReturnType<typeof loadConfig>): {
  repository: CatalogRepository;
  mode: "firebase-rtdb-ro" | "in-memory";
} {
  const hasFirebaseCreds = Boolean(
    config.firebaseDatabaseUrl &&
      (config.firebaseServiceAccountPath || config.firebaseServiceAccountJson),
  );

  if (hasFirebaseCreds && config.firebaseDatabaseUrl) {
    return {
      mode: "firebase-rtdb-ro",
      repository: new FirebaseRtdbRepository({
        databaseUrl: config.firebaseDatabaseUrl,
        serviceAccountPath: config.firebaseServiceAccountPath,
        serviceAccountJson: config.firebaseServiceAccountJson,
        cacheTtlMs: config.catalogCacheTtlMs,
        lostDemandFilePath: config.lostDemandFilePath,
      }),
    };
  }

  return {
    mode: "in-memory",
    repository: new InMemoryCatalogRepository({
      lostDemandFilePath: config.lostDemandFilePath,
    }),
  };
}

async function main() {
  const config = loadConfig();
  const { repository, mode } = createRepository(config);

  const app = buildApp({
    repository,
    apiToken: config.apiToken,
    logger: { level: config.logLevel },
  });

  await app.listen({ port: config.port, host: config.host });
  app.log.info({ port: config.port, host: config.host, mode }, "calvin-api online");
}

main().catch((error: unknown) => {
  console.error("Falha ao iniciar calvin-api:", error);
  process.exit(1);
});
