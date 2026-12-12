import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { abrirBanco, criarFuncionario } from "./banco.mjs";

const chrome = "/home/codespace/.agent-browser/browsers/chrome-157.0.8103.78/chrome";
const saida = "verificacao/catalogo";
mkdirSync(saida, { recursive: true });

const db = abrirBanco();
const email = `foto-${Date.now()}@siriuspratas.com`;
const senha = randomBytes(12).toString("base64url");
const idFuncionario = criarFuncionario(db, { nome: "Conferência Visual", email, papel: "funcionario", senha });

const b = await chromium.launch({ executablePath: chrome, headless: true });
const erros = [];

for (const [nome, w, h] of [["desktop", 1440, 900], ["celular", 390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  const p = await ctx.newPage();
  p.on("console", (m) => m.type() === "error" && erros.push(`${nome} console: ${m.text()}`));
  p.on("pageerror", (e) => erros.push(`${nome} pageerror: ${e.message}`));

  await p.goto("http://localhost:4600/catalogo", { waitUntil: "networkidle" });
  await p.screenshot({ path: `${saida}/${nome}-catalogo.png`, fullPage: false });

  await p.goto("http://localhost:4600/catalogo?categoria=aneis", { waitUntil: "networkidle" });
  await p.screenshot({ path: `${saida}/${nome}-sem-estoque.png`, fullPage: false });

  await p.goto("http://localhost:4600/catalogo/constellation-openwork-charm", { waitUntil: "networkidle" });
  await p.screenshot({ path: `${saida}/${nome}-produto.png`, fullPage: false });

  await p.goto("http://localhost:4600/admin", { waitUntil: "networkidle" });
  await p.screenshot({ path: `${saida}/${nome}-entrar.png`, fullPage: false });

  await p.fill('input[name="email"]', email);
  await p.fill('input[name="senha"]', senha);
  await Promise.all([p.waitForNavigation({ waitUntil: "networkidle" }), p.click('button[type="submit"]')]);
  await p.screenshot({ path: `${saida}/${nome}-painel.png`, fullPage: false });

  await p.goto("http://localhost:4600/admin/produto/1", { waitUntil: "networkidle" });
  await p.screenshot({ path: `${saida}/${nome}-editar.png`, fullPage: false });

  await ctx.close();
}

await b.close();
db.prepare("DELETE FROM movimentos_estoque WHERE funcionario_id = ?").run(idFuncionario);
db.prepare("DELETE FROM sessoes WHERE funcionario_id = ?").run(idFuncionario);
db.prepare("DELETE FROM funcionarios WHERE id = ?").run(idFuncionario);
console.log(erros.length ? "ERROS:\n" + erros.join("\n") : "sem erros de console");
