import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import type { Plugin } from "vite";

const hash = (content: string | Buffer) => createHash("sha256").update(content).digest("hex").slice(0, 10);
const list = (dir: string) => readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => `${entry.parentPath}/${entry.name}`.slice(dir.length + 1)).sort();

/** Images et sons de `public/`, avec leur empreinte : le jeu les demande à une adresse qui change avec eux. */
function publicFiles(): Record<string, string> {
  const dir = fileURLToPath(new URL("public", import.meta.url));
  return Object.fromEntries(list(dir).filter((file) => /^(sprites|audio)\//.test(file))
    .map((file) => [file, hash(readFileSync(`${dir}/${file}`))]));
}

/** Écrit `sw.js`, qui garde le jeu entier sur le téléphone, avec la liste des fichiers de cette version. */
function offline(files: Record<string, string>): Plugin {
  let out = "";
  return {
    name: "teenis-offline",
    apply: "build",
    configResolved(config) {
      out = fileURLToPath(new URL(config.build.outDir, `file://${encodeURI(config.root)}/`));
    },
    closeBundle() {
      const built = list(`${out}/assets`).filter((file) => !file.endsWith(".woff")).map((file) => `/assets/${file}`);
      const urls = [...built, ...Object.entries(files).map(([file, version]) => `/${file}?v=${version}`)];
      const template = readFileSync(new URL("sw.js", import.meta.url), "utf8");
      const page = readFileSync(`${out}/index.html`, "utf8");
      writeFileSync(`${out}/sw.js`, template
        .replace("__VERSION__", JSON.stringify(hash(page + urls.join() + template)))
        .replace("__URLS__", JSON.stringify(urls)));
    },
  };
}

export default defineConfig(({ command }) => {
  const files = command === "build" ? publicFiles() : {};
  return {
    // Accessible depuis un téléphone sur le même Wi-Fi.
    server: { host: true, port: 5173 },
    build: { target: "es2022", chunkSizeWarningLimit: 2000 },
    define: { __FILES__: JSON.stringify(files) },
    plugins: [offline(files)],
  };
});
