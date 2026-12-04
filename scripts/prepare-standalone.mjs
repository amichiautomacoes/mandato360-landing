import { access, cp, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const projectRoot = new URL("../", import.meta.url);
const bundleRoot = new URL(".next/standalone/", projectRoot);

await access(new URL("server.js", bundleRoot));
await mkdir(new URL(".next/", bundleRoot), { recursive: true });
await Promise.all([
  cp(
    fileURLToPath(new URL("public/", projectRoot)),
    fileURLToPath(new URL("public/", bundleRoot)),
    { recursive: true },
  ),
  cp(
    fileURLToPath(new URL(".next/static/", projectRoot)),
    fileURLToPath(new URL(".next/static/", bundleRoot)),
    { recursive: true },
  ),
]);

console.log("Bundle de producao preparado com imagens, fontes, videos, CSS e JavaScript.");
