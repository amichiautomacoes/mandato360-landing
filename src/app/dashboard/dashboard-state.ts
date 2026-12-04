export const sections = [
  { id: "raiox", label: "Raio X Eleitoral", icon: "raiox" },
  { id: "dna", label: "DNA Eleitoral", icon: "dna" },
  { id: "expansao", label: "Expansão 2030", icon: "target" },
  { id: "impacto", label: "Impacto político", icon: "impacto" },
  { id: "dre", label: "DRE Campanha", icon: "dre" },
] as const;

export type SectionId = (typeof sections)[number]["id"];
export type Search = Record<string, string | string[] | undefined>;
export type Filter = Record<string, string>;

export function value(search: Search, key: string) {
  const item = search[key];
  return typeof item === "string" ? item : "";
}

export function dashboardHref(filters: Filter): "/dashboard" | `/dashboard?${string}` {
  const query = new URLSearchParams(Object.entries(filters).filter(([, item]) => item !== ""));
  return query.size ? `/dashboard?${query}` : "/dashboard";
}

const integer = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function numberText(amount: number | null | undefined) {
  return amount == null ? "—" : integer.format(amount);
}

export function percent(amount: number | string | null | undefined) {
  return amount == null ? "—" : `${decimal.format(Number(amount))}%`;
}

export function money(amount: number | string | null | undefined) {
  return amount == null ? "—" : currency.format(Number(amount));
}

export function titleText(text: string) {
  return text.replaceAll("_", " ").toLocaleLowerCase("pt-BR").replace(/^./u, (first) => first.toLocaleUpperCase("pt-BR"));
}
