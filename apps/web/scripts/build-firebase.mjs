import { spawnSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"

const require = createRequire(import.meta.url)
const appDir = fileURLToPath(new URL("../", import.meta.url))
const htmlPath = new URL("../out/sistema-demo/index.html", import.meta.url)

// Configuração pública do app Web registrado no Firebase.
const firebaseConfig = {
  apiKey: "AIzaSyBiuVCX2nesPRAbDox8oZ9LGhAh9z8lcOQ",
  authDomain: "calvin-cell.firebaseapp.com",
  databaseURL: "https://calvin-cell-default-rtdb.firebaseio.com",
  projectId: "calvin-cell",
  storageBucket: "calvin-cell.firebasestorage.app",
  messagingSenderId: "490274674306",
  appId: "1:490274674306:web:3594bbf82898425e47c69b",
}

const result = spawnSync(process.execPath, [require.resolve("next/dist/bin/next"), "build"], {
  cwd: appDir,
  env: { ...process.env, NEXT_PUBLIC_CALVIN_PRODUCAO: "1" },
  stdio: "inherit",
})
if (result.error) throw result.error
if (result.status !== 0) process.exit(result.status ?? 1)

const demoScript = /<script id="calvin-firebase-demo">[\s\S]*?<\/script>/
const demoConfig = /^\s*const firebaseConfig = \{ apiKey: 'demo'[^\n]+;$/m
const demoLogin = /^\s*<p class="login-demo">[^\n]+<\/p>$/m
const original = readFileSync(htmlPath, "utf8")
if (![demoScript, demoConfig, demoLogin].every(pattern => pattern.test(original))) {
  throw new Error("A estrutura da demonstração mudou. Confira o HTML antes de publicar.")
}

// O sistema existente usa a API namespaced. A ordem coincide com a do site atual.
const sdk = "https://www.gstatic.com/firebasejs/10.5.0"
const scripts = ["app", "auth", "database"]
  .map(service => `<script src="${sdk}/firebase-${service}-compat.js"></script>`)
  .join("\n")
const html = original
  .replace(demoScript, scripts)
  .replace(demoConfig, "\n        const firebaseConfig = " + JSON.stringify(firebaseConfig, null, 2) + ";")
  .replace(demoLogin, "")

if (html.includes("id=\"calvin-firebase-demo\"") || html.includes("apiKey: 'demo'")) {
  throw new Error("Ainda existe configuração simulada na exportação.")
}
writeFileSync(htmlPath, html)
console.log("Exportação do Aurora para Firebase em apps/web/out.")
