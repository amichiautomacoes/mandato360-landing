export const sections = [
  { id: "raiox", label: "RaioX Territorial", icon: "raiox" },
  { id: "dna", label: "DNA do Eleitor", icon: "dna" },
  { id: "dre", label: "DRE Campanha", icon: "dre" },
  { id: "impacto", label: "Impacto político", icon: "impacto" },
] as const;

export type SectionId = (typeof sections)[number]["id"];
export type Search = Record<string, string | string[] | undefined>;
export type Filter = Record<string, string>;

export const demographicDimensions: Record<string, string> = {
  genero: "Gênero", idade: "Faixa etária", escolaridade: "Escolaridade", estado_civil: "Estado civil",
};

export function value(search: Search, key: string) {
  const item = search[key];
  return typeof item === "string" ? item : "";
}

export function cityCode(code: string) {
  return /^\d{7}$/.test(code) ? code : "";
}

export function omit(filters: Filter, ...names: string[]): Filter {
  return Object.fromEntries(Object.entries(filters).filter(([key]) => !names.includes(key)));
}

export function dashboardHref(filters: Filter): "/dashboard" | `/dashboard?${string}` {
  const query = new URLSearchParams(Object.entries(filters).filter(([, item]) => item !== ""));
  return query.size ? `/dashboard?${query}` : "/dashboard";
}

const integer = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function decimalText(amount: number | string | null | undefined) {
  return amount == null ? "Indisponível" : decimal.format(Number(amount));
}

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
