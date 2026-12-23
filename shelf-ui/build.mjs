import { build } from "esbuild";
import { copyFile, cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL(".", import.meta.url));
const out = path.resolve(root, "../public/shelf");
process.chdir(root);
await mkdir(out, { recursive: true });
await build({
  absWorkingDir: root, entryPoints: ["app/main.tsx"], bundle: true, jsx: "automatic",
  alias: { "~": path.resolve("app"), "@shelf/quantity-control": path.resolve("app/quantity-control") },
  outfile: path.join(out, "inventory.js"), minify: true, target: "chrome130",
  define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
  banner: { js: "/*! Shelf 2.6.1 | AGPL-3.0 | Shelf Asset Management, Inc. | Adaptación local de Arco Iris */" },
});
const styles = ["tailwind", "styles/fonts", "styles/global", "styles/layout/breadcrumbs", "styles/layout/button-group", "styles/assets"];
const css = await Promise.all(styles.map(name => readFile("app/" + name + ".css", "utf8")));
const input = path.resolve("node_modules/shelf-input.css");
await writeFile(input, css.join("\n"));
execFileSync(process.execPath, [require.resolve("tailwindcss/lib/cli.js"), "-c", "tailwind.config.ts", "-i", input, "-o", path.join(out, "inventory.css"), "--minify"], { stdio: "inherit" });
await cp("static", path.join(out, "static"), { recursive: true });
const document = await readFile("index.html", "utf8");
await writeFile(path.join(out, "index.html"), document.replace('<base href="./shelf/" />', ""));
await copyFile("LICENSE", path.join(out, "LICENSE.txt"));
