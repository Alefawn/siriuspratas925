import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { abrirBanco, listarImagens } from "./banco.mjs";

const chrome = "/home/codespace/.agent-browser/browsers/chrome-157.0.8103.78/chrome";
const saida = "verificacao/admin";
mkdirSync(saida, { recursive: true });

const db = abrirBanco();
const b = await chromium.launch({ executablePath: chrome, headless: true });
const erros = [];

for (const [nome, w, h] of [["desktop", 1440, 900], ["celular", 390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  const p = await ctx.newPage();
  p.on("console", (m) => m.type() === "error" && erros.push(`${nome}: ${m.text()}`));
  p.on("pageerror", (e) => erros.push(`${nome}: ${e.message}`));

  await p.goto("http://localhost:4600/admin", { waitUntil: "networkidle" });
  await p.fill('input[name="email"]', "chefe@siriuspratas.com");
  await p.fill('input[name="senha"]', "sirius2026");
  await Promise.all([p.waitForNavigation({ waitUntil: "networkidle" }), p.click('button[type="submit"]')]);
  await p.screenshot({ path: `${saida}/${nome}-painel.png` });

  await p.goto("http://localhost:4600/admin/config", { waitUntil: "networkidle" });
  await p.screenshot({ path: `${saida}/${nome}-config.png` });

  await p.goto("http://localhost:4600/admin/produto/1", { waitUntil: "networkidle" });
  await p.screenshot({ path: `${saida}/${nome}-produto.png` });

  await ctx.close();
}

await b.close();
db.prepare("DELETE FROM sessoes").run();
console.log(erros.length ? "ERROS:\n" + erros.join("\n") : "sem erros de console");
