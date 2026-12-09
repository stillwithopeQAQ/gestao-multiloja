import type {
  LostDemandInput,
  LostDemandRecord,
  LostDemandSummaryItem,
  RawCatalogProduct,
} from "../types.js";
import type { CatalogRepository } from "./catalog-repository.js";
import { LostDemandStore } from "./lost-demand-store.js";

export const DEFAULT_DEMO_CATALOG: RawCatalogProduct[] = [
  {
    id: "prod-ip13-jk",
    nome: "Frontal iPhone 13 JK",
    categoria: "Frontais",
    subcategoria: "Apple",
    linha: "JK",
    quantidade: 6,
    preco: 210,
    custo: 120,
    margem: 42.8,
    precoAtacado: 165,
    loja: "2",
    minimo: 2,
  },
  {
    id: "prod-ip13-oled",
    nome: "Frontal iPhone 13 OLED Original",
    categoria: "Frontais",
    subcategoria: "Apple",
    linha: "OLED",
    quantidade: 2,
    preco: 420,
    custo: 260,
    margem: 38.1,
    precoAtacado: 340,
    loja: "1",
    minimo: 1,
  },
  {
    id: "prod-a03-core-sem-aro",
    nome: "Frontal Galaxy A03 Core Sem Aro",
    categoria: "Frontais",
    subcategoria: "Samsung",
    linha: "Incell",
    quantidade: 4,
    preco: 95,
    custo: 48,
    margem: 49.4,
    precoAtacado: 72,
    loja: "2",
    minimo: 2,
  },
  {
    id: "prod-a03-core-com-aro",
    nome: "Frontal Galaxy A03 Core Com Aro",
    categoria: "Frontais",
    subcategoria: "Samsung",
    linha: "Incell",
    quantidade: 0,
    preco: 115,
    custo: 60,
    margem: 47.8,
    precoAtacado: 88,
    loja: "2",
    minimo: 2,
  },
  {
    id: "prod-moto-g75",
    nome: "Frontal Moto G75 Com Aro Original",
    categoria: "Frontais",
    subcategoria: "Motorola",
    linha: "Original",
    quantidade: 3,
    preco: 260,
    custo: 155,
    margem: 40.3,
    precoAtacado: 210,
    loja: "1",
    minimo: 1,
  },
  {
    id: "prod-bat-m31",
    nome: "Bateria Galaxy M31 Original",
    categoria: "Baterias",
    subcategoria: "Samsung",
    linha: "Original",
    quantidade: 5,
    preco: 85,
    custo: 40,
    margem: 52.9,
    precoAtacado: 65,
    loja: "2",
    minimo: 2,
  },
  {
    id: "prod-dock-11-pro",
    nome: "Dock de Carga iPhone 11 Pro",
    categoria: "Docks e Conectores",
    subcategoria: "Apple",
    linha: "Premium",
    quantidade: 4,
    preco: 65,
    custo: 28,
    margem: 56.9,
    precoAtacado: 48,
    loja: "1",
    minimo: 2,
  },
];

export class InMemoryCatalogRepository implements CatalogRepository {
  private readonly products: RawCatalogProduct[];
  private readonly lostDemands: LostDemandStore;

  constructor(options?: {
    products?: RawCatalogProduct[];
    lostDemands?: LostDemandRecord[];
    lostDemandFilePath?: string;
  }) {
    this.products = [...(options?.products ?? DEFAULT_DEMO_CATALOG)];
    this.lostDemands = new LostDemandStore({
      initialRecords: options?.lostDemands,
      filePath: options?.lostDemandFilePath,
    });
  }

  async listProducts(): Promise<RawCatalogProduct[]> {
    return this.products.map((p) => ({ ...p }));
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
