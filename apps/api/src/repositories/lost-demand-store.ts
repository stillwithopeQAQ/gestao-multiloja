import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { normalizeQueryText } from "../search/catalog-search.js";
import type {
  LostDemandInput,
  LostDemandRecord,
  LostDemandSummaryItem,
  OrigemDemanda,
} from "../types.js";

export class LostDemandStore {
  private readonly records: LostDemandRecord[] = [];
  private readonly filePath?: string;

  constructor(options?: { initialRecords?: LostDemandRecord[]; filePath?: string }) {
    this.filePath = options?.filePath;
    if (options?.initialRecords) {
      this.records.push(...options.initialRecords);
    }
    if (this.filePath && existsSync(this.filePath)) {
      const content = readFileSync(this.filePath, "utf8");
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const parsed = JSON.parse(trimmed) as LostDemandRecord;
          if (parsed && typeof parsed.termo === "string") {
            this.records.push(parsed);
          }
        } catch {
          // Ignore malformed lines in append log
        }
      }
    }
  }

  register(input: LostDemandInput): LostDemandRecord {
    const termo = input.termo.trim();
    const record: LostDemandRecord = {
      id: randomUUID(),
      termo,
      termoNormalizado: normalizeQueryText(termo) || termo.toLowerCase(),
      origem: input.origem,
      dataISO: input.dataISO,
      ...(input.telefoneHash ? { telefoneHash: input.telefoneHash } : {}),
    };

    this.records.push(record);

    if (this.filePath) {
      mkdirSync(dirname(this.filePath), { recursive: true });
      appendFileSync(this.filePath, `${JSON.stringify(record)}\n`, "utf8");
    }

    return record;
  }

  summarize(dias: number, now: Date = new Date()): LostDemandSummaryItem[] {
    const cutoffMs = now.getTime() - dias * 24 * 60 * 60 * 1000;
    const grouped = new Map<
      string,
      {
        termo: string;
        quantidadeConsultas: number;
        origens: Record<OrigemDemanda, number>;
        ultimaConsultaISO: string;
      }
    >();

    for (const rec of this.records) {
      const ts = Date.parse(rec.dataISO);
      if (!Number.isFinite(ts) || ts < cutoffMs || ts > now.getTime() + 60_000) {
        continue;
      }

      const key = rec.termoNormalizado;
      const existing = grouped.get(key);
      if (!existing) {
        grouped.set(key, {
          termo: rec.termo,
          quantidadeConsultas: 1,
          origens: {
            cliente: rec.origem === "cliente" ? 1 : 0,
            shopping: rec.origem === "shopping" ? 1 : 0,
          },
          ultimaConsultaISO: rec.dataISO,
        });
      } else {
        existing.quantidadeConsultas += 1;
        existing.origens[rec.origem] += 1;
        if (rec.dataISO > existing.ultimaConsultaISO) {
          existing.ultimaConsultaISO = rec.dataISO;
          existing.termo = rec.termo;
        }
      }
    }

    return [...grouped.values()].sort((a, b) => {
      if (b.quantidadeConsultas !== a.quantidadeConsultas) {
        return b.quantidadeConsultas - a.quantidadeConsultas;
      }
      return b.ultimaConsultaISO.localeCompare(a.ultimaConsultaISO);
    });
  }
}
