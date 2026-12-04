import rawContent from "../data/content.json";
import type { LandingContent } from "../types/content";

// A atribuicao verifica o JSON contra o contrato sem esconder erros com casts.
// A importacao e resolvida no build; alteracoes exigem uma nova publicacao.
export const content: LandingContent = rawContent;
