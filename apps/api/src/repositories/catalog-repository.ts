import type {
  LostDemandInput,
  LostDemandRecord,
  LostDemandSummaryItem,
  RawCatalogProduct,
} from "../types.js";

export interface CatalogRepository {
  listProducts(): Promise<RawCatalogProduct[]>;
  registerLostDemand(input: LostDemandInput): Promise<LostDemandRecord>;
  summarizeLostDemand(dias: number, now?: Date): Promise<LostDemandSummaryItem[]>;
}
