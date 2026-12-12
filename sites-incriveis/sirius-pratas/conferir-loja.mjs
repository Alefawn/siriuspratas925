import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { abrirBanco, criarFuncionario, definirSenha } from "./banco.mjs";

const chrome = "/home/codespace/.agent-browser/browsers/chrome-157.0.8103.78/chrome";
const saida = "verificacao/loja";
mkdirSync(saida, { recursive: true });

const db = abrirBanco();
const emails = [];
const senha = randomBytes(9).toString("base64url");
// usa o chefe já semeado e devolve a senha ao estado "primeiro acesso" no fim
const chefe = db.prepare("SELECT id, email FROM funcionarios WHERE papel = 'chefe' ORDER BY id LIMIT 1").get();
const emailChefe = chefe.email;
const senhaChefe = randomBytes(9).toString("base64url");
definirSenha(db, chefe.id, senhaChefe);

const b = await chromium.launch({ executablePath: chrome, headless: true });
const erros = [];

for (const [nome, w, h] of [["desktop", 1440, 900], ["celular", 390, 844]]) {
  const email = `visual-${nome}-${Date.now()}@teste.com`;
  emails.push(email);
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  const p = await ctx.newPage();
  p.on("console", (m) => m.type() === "error" && erros.push(`${nome}: ${m.text()}`));
  p.on("pageerror", (e) => erros.push(`${nome}: ${e.message}`));

  await p.goto("http://localhost:4600/entrar?modo=cadastrar", { waitUntil: "networkidle" });
  await p.screenshot({ path: `${saida}/${nome}-entrar.png` });

  await p.fill('input[name="nome"]', "Cliente Visual");
  await p.fill('input[name="email"]', email);
  await p.fill('input[name="senha"]', senha);
  await Promise.all([p.waitForNavigation({ waitUntil: "networkidle" }), p.click('button[type="submit"]')]);

  await p.goto("http://localhost:4600/catalogo", { waitUntil: "networkidle" });
  await p.click(".cartao:not(.cartao-sem) a");
  await p.waitForLoadState("networkidle");
  await Promise.all([p.waitForNavigation({ waitUntil: "networkidle" }), p.click('form[action="/carrinho/adicionar"] button')]);
  await p.screenshot({ path: `${saida}/${nome}-produto-adicionado.png` });

  await p.goto("http://localhost:4600/carrinho", { waitUntil: "networkidle" });
  await p.screenshot({ path: `${saida}/${nome}-carrinho.png` });

  await p.goto("http://localhost:4600/checkout", { waitUntil: "networkidle" });
  await p.screenshot({ path: `${saida}/${nome}-checkout.png` });
  await Promise.all([p.waitForNavigation({ waitUntil: "networkidle" }), p.click('.checkout-form button[type="submit"]')]);
  await p.screenshot({ path: `${saida}/${nome}-pedido.png` });

  await Promise.all([p.waitForNavigation({ waitUntil: "networkidle" }), p.click('form[action$="/pix"] button')]);
  await p.screenshot({ path: `${saida}/${nome}-pix.png` });

  await p.goto("http://localhost:4600/conta", { waitUntil: "networkidle" });
  await p.screenshot({ path: `${saida}/${nome}-conta.png` });

  await ctx.close();
}

const ctxChefe = await b.newContext({ viewport: { width: 1440, height: 900 } });
const pc = await ctxChefe.newPage();
pc.on("console", (m) => m.type() === "error" && erros.push(`chefe: ${m.text()}`));
await pc.goto("http://localhost:4600/admin", { waitUntil: "networkidle" });
await pc.fill('input[name="email"]', emailChefe);
await pc.fill('input[name="senha"]', senhaChefe);
await Promise.all([pc.waitForNavigation({ waitUntil: "networkidle" }), pc.click('button[type="submit"]')]);
await pc.screenshot({ path: `${saida}/desktop-painel-pedidos.png` });
await pc.goto("http://localhost:4600/admin/equipe", { waitUntil: "networkidle" });
await pc.screenshot({ path: `${saida}/desktop-equipe.png` });
await ctxChefe.close();

await b.close();

for (const email of emails) {
  const cliente = db.prepare("SELECT id FROM clientes WHERE email = ?").get(email);
  if (!cliente) continue;
  db.prepare("DELETE FROM pagamentos WHERE pedido_id IN (SELECT id FROM pedidos WHERE email = ?)").run(email);
  db.prepare("DELETE FROM pedido_itens WHERE pedido_id IN (SELECT id FROM pedidos WHERE email = ?)").run(email);
  db.prepare("DELETE FROM pedidos WHERE email = ?").run(email);
  db.prepare("DELETE FROM carrinho_itens WHERE carrinho_id IN (SELECT id FROM carrinhos WHERE cliente_id = ?)").run(cliente.id);
  db.prepare("DELETE FROM carrinhos WHERE cliente_id = ?").run(cliente.id);
  db.prepare("DELETE FROM sessoes_cliente WHERE cliente_id = ?").run(cliente.id);
  db.prepare("DELETE FROM clientes WHERE id = ?").run(cliente.id);
}
db.prepare("DELETE FROM sessoes WHERE funcionario_id = ?").run(chefe.id);
db.prepare("UPDATE funcionarios SET senha_hash = NULL, senha_salt = NULL WHERE id = ?").run(chefe.id);

console.log(erros.length ? "ERROS:\n" + erros.join("\n") : "sem erros de console");
