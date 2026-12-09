import { timingSafeEqual } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";

function constantTimeMatch(expected: string, actual: string): boolean {
  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(actual, "utf8");
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, actualBuf);
}

export function createBearerAuthHook(expectedToken: string) {
  return async function bearerAuthHook(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> {
    if (!expectedToken) {
      await reply.code(503).send({
        error: "service_unconfigured",
        message: "CALVIN_API_TOKEN nao configurado no servidor.",
      });
      return;
    }

    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      await reply.code(401).send({
        error: "unauthorized",
        message: "Header Authorization: Bearer <token> obrigatorio.",
      });
      return;
    }

    const providedToken = authHeader.slice("Bearer ".length).trim();
    if (!providedToken || !constantTimeMatch(expectedToken, providedToken)) {
      await reply.code(401).send({
        error: "unauthorized",
        message: "Token invalido.",
      });
      return;
    }
  };
}
