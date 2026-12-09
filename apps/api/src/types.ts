export type LojaFiltro = "shopping" | "atacado" | "todas";
export type LojaNome = "shopping" | "atacado";
export type OrigemDemanda = "cliente" | "shopping";
export type DisponibilidadeStatus =
  | "disponivel"
  | "estoque_baixo"
  | "sob_pedido"
  | "sem_estoque";

export interface RawCatalogProduct {
  id: string;
  nome: string;
  categoria?: string;
  subcategoria?: string;
  linha?: string;
  categoriaImportada?: string;
  quantidade: number;
  preco: number;
  /** Campos internos nunca expostos na resposta publica */
  custo?: number | null;
  margem?: number | null;
  precoAtacado?: number | null;
  minimo?: number;
  loja?: "1" | "2" | 1 | 2 | string;
  disponibilidade?: string;
}

export interface PublicPartItem {
  id: string;
  nome: string;
  categoria: string;
  qualidade: string | null;
  variante: string | null;
  disponivel: boolean;
  disponibilidade: DisponibilidadeStatus;
  quantidade: number;
  precoVenda: number;
  loja: LojaNome;
}

export interface LostDemandInput {
  termo: string;
  origem: OrigemDemanda;
  dataISO: string;
  telefoneHash?: string;
}

export interface LostDemandRecord extends LostDemandInput {
  id: string;
  termoNormalizado: string;
}

export interface LostDemandSummaryItem {
  termo: string;
  quantidadeConsultas: number;
  origens: Record<OrigemDemanda, number>;
  ultimaConsultaISO: string;
}
