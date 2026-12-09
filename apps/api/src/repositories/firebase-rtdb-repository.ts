import { readFileSync } from "node:fs";
import {
  cert,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from "firebase-admin/app";
import { getDatabase, type Database } from "firebase-admin/database";
import type {
  LostDemandInput,
  LostDemandRecord,
  LostDemandSummaryItem,
  RawCatalogProduct,
} from "../types.js";
import type { CatalogRepository } from "./catalog-repository.js";
import { LostDemandStore } from "./lost-demand-store.js";

export interface FirebaseRtdbOptions {
  databaseUrl: string;
  serviceAccountPath?: string;
  serviceAccountJson?: string;
  cacheTtlMs?: number;
  lostDemandFilePath?: string;
}

function loadServiceAccount(options: FirebaseRtdbOptions): ServiceAccount {
  if (options.serviceAccountJson) {
    return JSON.parse(options.serviceAccountJson) as ServiceAccount;
  }
  if (options.serviceAccountPath) {
    const raw = readFileSync(options.serviceAccountPath, "utf8");
    return JSON.parse(raw) as ServiceAccount;
  }
  throw new Error(
    "Credencial Firebase ausente: informe FIREBASE_SERVICE_ACCOUNT_PATH ou FIREBASE_SERVICE_ACCOUNT_JSON.",
  );
}

/**
 * Repositorio somente leitura para o catalogo/estoque no Firebase RTDB (`produtos`).
 * Nao realiza escritas no RTDB para preservar regras e dados de producao.
 */
export class FirebaseRtdbRepository implements CatalogRepository {
  private readonly db: Database;
  private readonly cacheTtlMs: number;
  private readonly lostDemands: LostDemandStore;
  private cachedProducts: RawCatalogProduct[] | null = null;
  private cachedAt = 0;

  constructor(options: FirebaseRtdbOptions) {
    const existingApp = getApps().find((app) => app.name === "calvin-api-ro");
    const app: App =
      existingApp ??
      initializeApp(
        {
          credential: cert(loadServiceAccount(options)),
          databaseURL: options.databaseUrl,
        },
        "calvin-api-ro",
      );

    this.db = getDatabase(app);
    this.cacheTtlMs = options.cacheTtlMs ?? 30_000;
    this.lostDemands = new LostDemandStore({
      filePath: options.lostDemandFilePath,
    });
  }

  async listProducts(): Promise<RawCatalogProduct[]> {
    const now = Date.now();
    if (this.cachedProducts && now - this.cachedAt < this.cacheTtlMs) {
      return this.cachedProducts;
    }

    const snapshot = await this.db.ref("produtos").once("value");
    const rawMap = snapshot.val() as Record<string, Record<string, unknown>> | null;

    if (!rawMap || typeof rawMap !== "object") {
      this.cachedProducts = [];
      this.cachedAt = now;
      return [];
    }

    const items: RawCatalogProduct[] = [];
    for (const [id, entry] of Object.entries(rawMap)) {
      if (!entry || typeof entry !== "object" || typeof entry.nome !== "string") {
        continue;
      }

      const quantidade = Number(entry.quantidade ?? 0);
      const preco = Number(entry.preco ?? 0);
      if (!Number.isFinite(quantidade) || !Number.isFinite(preco)) {
        continue;
      }

      items.push({
        id,
        nome: entry.nome,
        categoria:
          typeof entry.categoria === "string" ? entry.categoria : undefined,
        subcategoria:
          typeof entry.subcategoria === "string" ? entry.subcategoria : undefined,
        linha: typeof entry.linha === "string" ? entry.linha : undefined,
        categoriaImportada:
          typeof entry.categoriaImportada === "string"
            ? entry.categoriaImportada
            : undefined,
        quantidade,
        preco,
        minimo:
          typeof entry.minimo === "number" ? entry.minimo : undefined,
        loja:
          entry.loja !== undefined ? String(entry.loja) : "1",
        disponibilidade:
          typeof entry.disponibilidade === "string"
            ? entry.disponibilidade
            : undefined,
      });
    }

    this.cachedProducts = items;
    this.cachedAt = now;
    return items;
  }

  async registerLostDemand(input: LostDemandInput): Promise<LostDemandRecord> {
    return this.lostDemands.register(input);
  }

  async summarizeLostDemand(
    dias: number,
    now?: Date,
  ): Promise<LostDemandSummaryItem[]> {
    return this.lostDemands.summarize(dias, now);
  }
}
