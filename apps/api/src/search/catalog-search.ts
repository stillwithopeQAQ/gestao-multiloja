import type {
  DisponibilidadeStatus,
  LojaFiltro,
  LojaNome,
  PublicPartItem,
  RawCatalogProduct,
} from "../types.js";

const STOPWORDS = new Set([
  "o",
  "a",
  "os",
  "as",
  "um",
  "uma",
  "de",
  "do",
  "da",
  "dos",
  "das",
  "no",
  "na",
  "nos",
  "nas",
  "em",
  "e",
  "para",
  "pra",
  "por",
  "com",
  "sem",
  "tem",
  "teria",
  "voce",
  "voces",
  "vcs",
  "quero",
  "preciso",
  "procuro",
  "busco",
  "qual",
  "quais",
  "quanto",
  "ta",
  "esta",
  "custa",
  "custam",
  "valor",
  "valores",
  "preco",
  "precos",
  "estoque",
  "disponivel",
  "disponiveis",
  "peca",
  "pecas",
  "oi",
  "ola",
  "bom",
  "dia",
  "boa",
  "tarde",
  "noite",
  "favor",
  "me",
  "diga",
  "mostra",
  "mostre",
  "hoje",
  "agora",
  "real",
  "reais",
]);

const CATEGORY_PATTERNS: Array<{ pattern: RegExp; category: string }> = [
  { pattern: /\b(telas?|fronta(?:l|is))\b/, category: "frontais" },
  { pattern: /\b(baterias?|bat)\b/, category: "baterias" },
  {
    pattern: /\b(docks?|conectores?|conector(?:es)? de carga)\b/,
    category: "docks e conectores",
  },
  { pattern: /\b(tampas?|traseiras?)\b/, category: "componentes de reparo" },
  { pattern: /\bdisplays?\b/, category: "displays" },
  { pattern: /\btouch\b/, category: "touch" },
];

const QUALITY_LABELS: Array<[RegExp, string]> = [
  [/\bjk\b/i, "JK"],
  [/\boled\b/i, "OLED"],
  [/\bincell\b/i, "Incell"],
  [/\boriginal\b/i, "Original"],
  [/\bnacional\b/i, "Nacional"],
  [/\bpremium\b/i, "Premium"],
  [/\bcalibrad[ao]\b/i, "Calibrada"],
  [/\bvivid\b/i, "Vivid"],
  [/\bdiamond\b/i, "Diamond"],
  [/\bfoxconn\b/i, "Foxconn"],
  [/\bkbs\b/i, "KBS"],
  [/\bparalel[ao]\b/i, "Paralela"],
  [/\bsimples\b/i, "Simples"],
];

export function normalizeText(input: unknown): string {
  return String(input ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function normalizeQueryText(input: string): string {
  return normalizeText(input)
    .replace(/\biphones\b/g, "iphone")
    .replace(/\bip\b/g, "iphone")
    .replace(/\bsamsumg\b|\bsam\b/g, "samsung")
    .replace(/\bmotorola\b/g, "moto")
    .replace(/\bbat\b/g, "bateria")
    .replace(/\borig\b/g, "original")
    .replace(/\bincel\b/g, "incell")
    .replace(/\b(\d{1,2})\s+peo\b/g, "$1 pro")
    .replace(/\b(iphone|galaxy|moto)\s*(?=\d)/g, "$1 ")
    .replace(/\b(\d{1,2})\s*(pro|max|plus|mini)\b/g, "$1 $2")
    .replace(/\b([cs])\s*aro\b/g, (_, letter: string) =>
      letter === "c" ? "com aro" : "sem aro",
    );
}

export function resolveStoreName(loja: RawCatalogProduct["loja"]): LojaNome {
  return String(loja ?? "1") === "2" ? "atacado" : "shopping";
}

export function resolveAvailability(
  product: Pick<RawCatalogProduct, "quantidade" | "disponibilidade" | "nome">,
): DisponibilidadeStatus {
  if (/\bretirada\b/i.test(`${product.disponibilidade ?? ""} ${product.nome}`)) {
    return "sob_pedido";
  }
  if (product.quantidade <= 0) {
    return "sem_estoque";
  }
  if (product.quantidade === 1) {
    return "estoque_baixo";
  }
  return "disponivel";
}

export function extractQuality(product: RawCatalogProduct): string | null {
  const haystack = `${product.nome} ${product.linha ?? ""}`;
  for (const [regex, label] of QUALITY_LABELS) {
    if (regex.test(haystack)) {
      return label;
    }
  }
  return null;
}

export function extractVariant(product: RawCatalogProduct): string | null {
  const normalized = normalizeQueryText(product.nome);
  if (/\bcom aro\b/.test(normalized)) {
    return "com aro";
  }
  if (/\bsem aro\b/.test(normalized)) {
    return "sem aro";
  }
  return null;
}

export function isTermSimilar(term: string, candidate: string): boolean {
  if (term === candidate) {
    return true;
  }
  if (
    term.length < 4 ||
    /\d/.test(term + candidate) ||
    Math.abs(term.length - candidate.length) > 1
  ) {
    return false;
  }

  let i = 0;
  while (i < term.length && term[i] === candidate[i]) {
    i++;
  }
  if (term.length > candidate.length) {
    return term.slice(i + 1) === candidate.slice(i);
  }
  if (term.length < candidate.length) {
    return term.slice(i) === candidate.slice(i + 1);
  }
  return (
    term.slice(i + 1) === candidate.slice(i + 1) ||
    (term[i] === candidate[i + 1] &&
      term[i + 1] === candidate[i] &&
      term.slice(i + 2) === candidate.slice(i + 2))
  );
}

interface ParsedQuery {
  category: string | null;
  variant: "com aro" | "sem aro" | null;
  tokens: string[];
  iphoneModel: string | null;
}

export function parseSearchQuery(rawQuery: string): ParsedQuery {
  const normalized = normalizeQueryText(rawQuery);

  let category: string | null = null;
  for (const entry of CATEGORY_PATTERNS) {
    if (entry.pattern.test(normalized)) {
      category = entry.category;
      break;
    }
  }

  const variantMatch = /\b(com|sem)\s+aro\b/.exec(normalized);
  const variant = variantMatch
    ? (`${variantMatch[1]} aro` as "com aro" | "sem aro")
    : null;

  let tokens = normalized
    .split(/\s+/)
    .filter(Boolean)
    .filter((token) => !STOPWORDS.has(token))
    .filter(
      (token) =>
        !/^(telas?|fronta(?:l|is)|baterias?|bat|docks?|conectores?|conector|carga|tampas?|traseiras?|displays?|touch)$/.test(
          token,
        ),
    );

  if (variant) {
    tokens = tokens.filter((t) => t !== "com" && t !== "sem" && t !== "aro");
  }

  // If user queried e.g. "dock 11 pro" or "tela 13", infer iPhone model guard
  let iphoneModel: string | null = null;
  const iphoneIndex = tokens.indexOf("iphone");
  const modelSource =
    iphoneIndex >= 0 ? tokens.slice(iphoneIndex + 1).join(" ") : tokens.join(" ");
  const modelMatch = /\b(\d{1,2}(?:\s+(?:pro|max|plus|mini|e))*)\b/.exec(
    modelSource,
  );
  if (
    modelMatch &&
    (iphoneIndex >= 0 ||
      category === "frontais" ||
      category === "docks e conectores")
  ) {
    iphoneModel = modelMatch[1] ?? null;
  }

  return {
    category,
    variant,
    tokens,
    iphoneModel,
  };
}

function matchesCategory(
  product: RawCatalogProduct,
  requestedCategory: string,
): boolean {
  const catPath = normalizeText(
    [product.categoria, product.subcategoria, product.categoriaImportada]
      .filter(Boolean)
      .join(" "),
  );
  if (catPath.includes(requestedCategory)) {
    return true;
  }

  const normalizedName = normalizeQueryText(product.nome);
  if (requestedCategory === "frontais") {
    return /\b(frontal|frontais|tela|display)\b/.test(normalizedName);
  }
  if (requestedCategory === "baterias") {
    return /\bbateria\b/.test(normalizedName);
  }
  if (requestedCategory === "docks e conectores") {
    return /\b(dock|conector)\b/.test(normalizedName);
  }
  if (requestedCategory === "componentes de reparo") {
    return /\b(tampa|traseira)\b/.test(normalizedName);
  }
  return catPath.includes(requestedCategory) || normalizedName.includes(requestedCategory);
}

function matchProduct(
  product: RawCatalogProduct,
  parsed: ParsedQuery,
): { matched: boolean; score: number } {
  if (!parsed.category && parsed.tokens.length === 0 && !parsed.variant) {
    return { matched: false, score: 0 };
  }

  if (parsed.category && !matchesCategory(product, parsed.category)) {
    return { matched: false, score: 0 };
  }

  const normalizedName = normalizeQueryText(product.nome);
  const fullText = normalizeQueryText(
    [
      product.nome,
      product.categoria,
      product.subcategoria,
      product.linha,
      product.categoriaImportada,
    ]
      .filter(Boolean)
      .join(" "),
  );
  const candidateTokens = fullText.split(/\s+/).filter(Boolean);
  const paddedText = ` ${fullText} `;

  if (parsed.variant && !paddedText.includes(` ${parsed.variant} `)) {
    return { matched: false, score: 0 };
  }

  let score = parsed.category ? 10 : 0;

  for (const token of parsed.tokens) {
    if (paddedText.includes(` ${token} `)) {
      score += 10;
    } else if (candidateTokens.some((c) => isTermSimilar(token, c))) {
      score += 5;
    } else {
      return { matched: false, score: 0 };
    }
  }

  if (parsed.iphoneModel && /\biphone\b/.test(normalizedName)) {
    const afterIphone = normalizedName.split(/\biphone\b/).slice(1).join(" ");
    const itemModels: string[] =
      afterIphone.match(/\b\d{1,2}(?:\s+(?:pro|max|plus|mini|e))*\b/g) ?? [];
    if (itemModels.length > 0 && !itemModels.includes(parsed.iphoneModel)) {
      return { matched: false, score: 0 };
    }
    if (itemModels.includes(parsed.iphoneModel)) {
      score += 8;
    }
  }

  if (product.quantidade > 0) {
    score += 3;
  }

  return { matched: true, score };
}

/**
 * Projects an internal catalog record to the public attendance DTO.
 * Never exposes `custo`, `margem`, or `precoAtacado`.
 */
export function toPublicPartItem(product: RawCatalogProduct): PublicPartItem {
  const disponibilidade = resolveAvailability(product);
  return {
    id: product.id,
    nome: product.nome,
    categoria: product.categoria?.trim() || "Sem categoria",
    qualidade: extractQuality(product),
    variante: extractVariant(product),
    disponivel:
      disponibilidade === "disponivel" || disponibilidade === "estoque_baixo",
    disponibilidade,
    quantidade: product.quantidade,
    precoVenda: product.preco,
    loja: resolveStoreName(product.loja),
  };
}

export function searchCatalog(
  products: RawCatalogProduct[],
  query: string,
  lojaFiltro: LojaFiltro = "todas",
): PublicPartItem[] {
  const parsed = parseSearchQuery(query);
  const scored: Array<{ item: PublicPartItem; score: number }> = [];

  for (const product of products) {
    const store = resolveStoreName(product.loja);
    if (lojaFiltro !== "todas" && store !== lojaFiltro) {
      continue;
    }

    const { matched, score } = matchProduct(product, parsed);
    if (!matched) {
      continue;
    }

    scored.push({
      item: toPublicPartItem(product),
      score,
    });
  }

  scored.sort((a, b) => {
    if (a.item.disponivel !== b.item.disponivel) {
      return a.item.disponivel ? -1 : 1;
    }
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    const nameCmp = a.item.nome.localeCompare(b.item.nome, "pt-BR", {
      numeric: true,
    });
    if (nameCmp !== 0) {
      return nameCmp;
    }
    return a.item.precoVenda - b.item.precoVenda;
  });

  return scored.map((entry) => entry.item);
}
