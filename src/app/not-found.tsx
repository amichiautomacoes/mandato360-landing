import Link from "next/link";

import { content } from "@/lib/content";

export default function NotFound() {
  return (
    <main id="main-content" className="pagina-dashboard" tabIndex={-1}>
      <section className="acesso-dashboard conteiner" aria-labelledby="not-found-title">
        <p className="marca">{content.brand.name}</p>
        <h1 id="not-found-title">Página não encontrada</h1>
        <p>
          O endereço solicitado não está disponível.
        </p>
        <Link className="botao" href="/">
          Voltar para a página inicial
        </Link>
      </section>
    </main>
  );
}
