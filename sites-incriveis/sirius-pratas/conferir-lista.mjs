import { chromium } from "playwright-core";

const chrome = "/home/codespace/.agent-browser/browsers/chrome-157.0.8103.78/chrome";
const b = await chromium.launch({ executablePath: chrome, headless: true });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const erros = [];
p.on("console", (m) => m.type() === "error" && erros.push(m.text()));
p.on("pageerror", (e) => erros.push(e.message));

await p.goto("http://localhost:4600/", { waitUntil: "networkidle" });
await p.evaluate(() => {
  const alvo = document.querySelector("#precos");
  window.scrollTo({ top: alvo.getBoundingClientRect().top + window.scrollY, behavior: "instant" });
});
await p.waitForTimeout(1500);
await p.screenshot({ path: "verificacao/catalogo/desktop-lista-precos.png" });

const itens = await p.$$eval("#lista .item", (els) =>
  els.map((e) => ({
    nome: e.querySelector(".item-nome")?.innerText,
    preco: e.querySelector(".item-preco")?.innerText,
    href: e.querySelector("a")?.getAttribute("href"),
    sem: e.classList.contains("item-sem")
  }))
);
console.log("itens na lista:", itens.length);
console.log("primeiro:", itens[0]);
console.log("ultimo:", itens[itens.length - 1]);
console.log("sem estoque:", itens.filter((i) => i.sem).length);
console.log("links externos:", itens.filter((i) => !i.href?.startsWith("/")).length);
console.log("contagem no rodapé da cena:", await p.$eval("#precos", (s) => s.innerText.match(/\d+ peças com estoque agora/)?.[0] || "não achou"));
console.log(erros.length ? "ERROS: " + erros.join(" | ") : "sem erros de console");
await b.close();
