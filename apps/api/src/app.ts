import Fastify, { type FastifyInstance } from "fastify";
import { z } from "zod";
import { createBearerAuthHook } from "./middleware/bearer-auth.js";
import { registerPricingRoutes } from "./pricing/pricing-routes.js";
import type { CatalogRepository } from "./repositories/catalog-repository.js";
import { searchCatalog } from "./search/catalog-search.js";

const consultarPecasSchema = z.object({
  query: z.string().trim().min(1, "Informe o termo de busca.").max(200),
  loja: z.enum(["shopping", "atacado", "todas"]).optional().default("todas"),
  incluirDetalhesInternos: z.boolean().optional().default(false),
});

const registrarDemandaSchema = z.object({
  termo: z.string().trim().min(1, "Informe o termo procurado.").max(200),
  origem: z.enum(["cliente", "shopping"]),
  dataISO: z
    .string()
    .datetime({ offset: true })
    .optional()
    .or(z.string().datetime().optional()),
  telefoneHash: z
    .string()
    .trim()
    .regex(/^[a-fA-F0-9]{16,128}$/, "telefoneHash deve ser um hash hex valido.")
    .optional(),
});

const resumoDemandaQuerySchema = z.object({
  dias: z.coerce.number().int().min(1).max(90).optional().default(7),
});

export interface BuildAppOptions {
  repository: CatalogRepository;
  apiToken: string;
  logger?: boolean | { level: string };
}

export function buildApp(options: BuildAppOptions): FastifyInstance {
  const app = Fastify({
    logger: options.logger ?? false,
    bodyLimit: 64 * 1024,
  });

  app.get("/health", async () => {
    return {
      status: "ok",
      service: "calvin-api",
      timestamp: new Date().toISOString(),
    };
  });

  app.register(
    async (v1) => {
      v1.addHook("onRequest", createBearerAuthHook(options.apiToken));

      v1.post("/pecas/consultar", async (request, reply) => {
        const parsed = consultarPecasSchema.safeParse(request.body);
        if (!parsed.success) {
          return reply.code(400).send({
            error: "validation_error",
            issues: parsed.error.issues,
          });
        }

        const { query, loja } = parsed.data;
        const catalog = await options.repository.listProducts();
        const itens = searchCatalog(catalog, query, loja);

        if (itens.length === 0) {
          return reply.send({
            encontrado: false,
            total: 0,
            itens: [],
            sugerirDemandaPerdida: true,
            mensagem:
              "Nenhuma peca encontrada para esta consulta. Registre a falta em /v1/demanda-perdida/registrar.",
          });
        }

        return reply.send({
          encontrado: true,
          total: itens.length,
          itens,
          sugerirDemandaPerdida: false,
        });
      });

      v1.post("/demanda-perdida/registrar", async (request, reply) => {
        const parsed = registrarDemandaSchema.safeParse(request.body);
        if (!parsed.success) {
          return reply.code(400).send({
            error: "validation_error",
            issues: parsed.error.issues,
          });
        }

        const record = await options.repository.registerLostDemand({
          termo: parsed.data.termo,
          origem: parsed.data.origem,
          dataISO: parsed.data.dataISO ?? new Date().toISOString(),
          telefoneHash: parsed.data.telefoneHash,
        });

        return reply.code(201).send({
          registrado: true,
          id: record.id,
          termo: record.termo,
          origem: record.origem,
          dataISO: record.dataISO,
        });
      });

      v1.get("/demanda-perdida/resumo", async (request, reply) => {
        const parsed = resumoDemandaQuerySchema.safeParse(request.query);
        if (!parsed.success) {
          return reply.code(400).send({
            error: "validation_error",
            issues: parsed.error.issues,
          });
        }

        const dias = parsed.data.dias;
        const ranking = await options.repository.summarizeLostDemand(dias);

        return reply.send({
          dias,
          totalPecasDistintas: ranking.length,
          topFaltas: ranking,
        });
      });

      registerPricingRoutes(v1);
    },
    { prefix: "/v1" },
  );

  return app;
}
