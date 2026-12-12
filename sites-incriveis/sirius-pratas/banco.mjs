/* Sirius Pratas — banco de dados do catálogo (SQLite nativo do Node, sem dependências).
 *
 * Guarda funcionários, sessões, categorias, produtos, estoque, movimentos de
 * estoque e as imagens das peças (BLOB dentro do próprio banco).
 *
 * Uso: node banco.mjs            cria/atualiza o esquema e semeia o catálogo
 *      node banco.mjs --zerar    apaga o arquivo e semeia de novo
 */
import { DatabaseSync } from "node:sqlite";
import { readFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const AQUI = dirname(fileURLToPath(import.meta.url));
export const CAMINHO_BANCO = join(AQUI, "dados", "catalogo.db");

const ESQUEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS funcionarios (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  nome          TEXT    NOT NULL,
  email         TEXT    NOT NULL UNIQUE,
  papel         TEXT    NOT NULL DEFAULT 'funcionario' CHECK (papel IN ('chefe','admin','funcionario')),
  senha_hash    TEXT,
  senha_salt    TEXT,
  ativo         INTEGER NOT NULL DEFAULT 1,
  criado_em     TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessoes (
  token          TEXT PRIMARY KEY,
  funcionario_id INTEGER NOT NULL REFERENCES funcionarios(id) ON DELETE CASCADE,
  criada_em      TEXT NOT NULL DEFAULT (datetime('now')),
  expira_em      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categorias (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  slug  TEXT NOT NULL UNIQUE,
  nome  TEXT NOT NULL,
  ordem INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS produtos (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  slug           TEXT    NOT NULL UNIQUE,
  nome           TEXT    NOT NULL,
  codigo         TEXT,
  categoria_id   INTEGER NOT NULL REFERENCES categorias(id),
  preco_centavos INTEGER NOT NULL CHECK (preco_centavos >= 0),
  descricao      TEXT    NOT NULL DEFAULT '',
  ativo          INTEGER NOT NULL DEFAULT 1,
  criado_em      TEXT    NOT NULL DEFAULT (datetime('now')),
  atualizado_em  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS estoque (
  produto_id    INTEGER PRIMARY KEY REFERENCES produtos(id) ON DELETE CASCADE,
  quantidade    INTEGER NOT NULL DEFAULT 0 CHECK (quantidade >= 0),
  reservado     INTEGER NOT NULL DEFAULT 0 CHECK (reservado >= 0),
  atualizado_em TEXT    NOT NULL DEFAULT (datetime('now')),
  atualizado_por INTEGER REFERENCES funcionarios(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS imagens (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  produto_id INTEGER NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
  nome       TEXT    NOT NULL,
  mime       TEXT    NOT NULL,
  bytes      BLOB    NOT NULL,
  alt        TEXT    NOT NULL DEFAULT '',
  ordem      INTEGER NOT NULL DEFAULT 0,
  criado_em  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS movimentos_estoque (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  produto_id     INTEGER NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
  delta          INTEGER NOT NULL,
  quantidade_apos INTEGER NOT NULL,
  motivo         TEXT    NOT NULL DEFAULT '',
  funcionario_id INTEGER REFERENCES funcionarios(id) ON DELETE SET NULL,
  criado_em      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_produtos_categoria ON produtos(categoria_id);
CREATE INDEX IF NOT EXISTS idx_imagens_produto ON imagens(produto_id);
CREATE INDEX IF NOT EXISTS idx_movimentos_produto ON movimentos_estoque(produto_id);

/* ---------- loja: clientes, carrinho, pedidos e pagamentos ---------- */

CREATE TABLE IF NOT EXISTS clientes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  nome        TEXT    NOT NULL,
  email       TEXT    NOT NULL UNIQUE,
  senha_hash  TEXT,
  senha_salt  TEXT,
  google_id   TEXT UNIQUE,
  telefone    TEXT,
  criado_em   TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessoes_cliente (
  token      TEXT PRIMARY KEY,
  cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  criada_em  TEXT NOT NULL DEFAULT (datetime('now')),
  expira_em  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS carrinhos (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_id   INTEGER REFERENCES clientes(id) ON DELETE CASCADE,
  token        TEXT UNIQUE,
  criado_em    TEXT NOT NULL DEFAULT (datetime('now')),
  atualizado_em TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS carrinho_itens (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  carrinho_id    INTEGER NOT NULL REFERENCES carrinhos(id) ON DELETE CASCADE,
  produto_id     INTEGER NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
  quantidade     INTEGER NOT NULL CHECK (quantidade > 0),
  preco_centavos INTEGER NOT NULL,
  UNIQUE (carrinho_id, produto_id)
);

CREATE TABLE IF NOT EXISTS pedidos (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  numero           TEXT    NOT NULL UNIQUE,
  cliente_id       INTEGER REFERENCES clientes(id) ON DELETE SET NULL,
  subtotal_centavos INTEGER NOT NULL,
  frete_centavos   INTEGER NOT NULL DEFAULT 0,
  total_centavos   INTEGER NOT NULL,
  status           TEXT    NOT NULL DEFAULT 'aguardando_pagamento'
                   CHECK (status IN ('aguardando_pagamento','pago','recusado','cancelado','enviado')),
  nome             TEXT    NOT NULL,
  email            TEXT    NOT NULL,
  telefone         TEXT    NOT NULL DEFAULT '',
  cep              TEXT    NOT NULL DEFAULT '',
  endereco         TEXT    NOT NULL DEFAULT '',
  criado_em        TEXT    NOT NULL DEFAULT (datetime('now')),
  atualizado_em    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pedido_itens (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  pedido_id      INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  produto_id     INTEGER REFERENCES produtos(id) ON DELETE SET NULL,
  nome           TEXT    NOT NULL,
  preco_centavos INTEGER NOT NULL,
  quantidade     INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS pagamentos (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  pedido_id      INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  metodo         TEXT    NOT NULL CHECK (metodo IN ('pix','cartao')),
  provedor       TEXT    NOT NULL,
  status         TEXT    NOT NULL DEFAULT 'pendente'
                 CHECK (status IN ('pendente','aprovado','recusado','expirado')),
  valor_centavos INTEGER NOT NULL,
  referencia     TEXT    NOT NULL,
  detalhe        TEXT    NOT NULL DEFAULT '',
  cartao_final   TEXT,
  cartao_bandeira TEXT,
  criado_em      TEXT    NOT NULL DEFAULT (datetime('now')),
  atualizado_em  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS oauth_estados (
  estado     TEXT PRIMARY KEY,
  criado_em  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS configuracoes (
  chave         TEXT PRIMARY KEY,
  valor         TEXT NOT NULL DEFAULT '',
  atualizado_em TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_carrinho_itens ON carrinho_itens(carrinho_id);
CREATE INDEX IF NOT EXISTS idx_pedidos_cliente ON pedidos(cliente_id);
CREATE INDEX IF NOT EXISTS idx_pagamentos_pedido ON pagamentos(pedido_id);
`;

/* Equipe semeada com senha conhecida: o login funciona no primeiro acesso.
 * Troque com `node banco.mjs --senha email=novaSenha`. */
export const SENHA_INICIAL = process.env.SENHA_INICIAL || "sirius2026";
const EQUIPE_INICIAL = [
  ["Direção Sirius", "chefe@siriuspratas.com", "chefe"],
  ["Balcão Sirius", "balcao@siriuspratas.com", "admin"],
  ["Estoque Sirius", "estoque@siriuspratas.com", "funcionario"]
];

const CATEGORIAS = [  ["charms", "Charms", 1],
  ["braceletes", "Braceletes", 2],
  ["aneis", "Anéis", 3],
  ["colares", "Colares", 4],
  ["brincos", "Brincos", 5],
  ["gravacao", "Gravação", 6],
  ["presentes", "Presentes", 7]
];

const FOTOS = {
  charm: [],
  bracelete: ["bracelete-01.jpg", "choker-01.jpg", "tornozeleira-01.jpg", "colar-01.jpg"]
};

/* Placeholder em SVG para peças ainda sem foto: fica no banco como qualquer
 * outra imagem e é servido por /imagem/<id>. */
function placeholderSvg(nome) {
  const inicial = (nome.match(/[A-Za-zÀ-ÿ]/) || ["S"])[0].toUpperCase();
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="640" height="640" role="img">
  <defs>
    <radialGradient id="g" cx="50%" cy="42%" r="62%">
      <stop offset="0%" stop-color="#1a1f2b"/>
      <stop offset="100%" stop-color="#080a10"/>
    </radialGradient>
    <linearGradient id="p" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#C9D2DC"/>
      <stop offset="50%" stop-color="#8B93A1"/>
      <stop offset="100%" stop-color="#EFEDE7"/>
    </linearGradient>
  </defs>
  <rect width="640" height="640" fill="url(#g)"/>
  <circle cx="320" cy="300" r="118" fill="none" stroke="url(#p)" stroke-width="10" opacity="0.85"/>
  <circle cx="320" cy="300" r="150" fill="none" stroke="#9CC3E8" stroke-width="1" opacity="0.35"/>
  <text x="320" y="316" text-anchor="middle" font-family="Georgia, serif" font-size="96" fill="#EFEDE7" opacity="0.9">${inicial}</text>
  <text x="320" y="500" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="17" letter-spacing="4" fill="#8B93A1">FOTO EM PRODUÇÃO</text>
</svg>`,
    "utf8"
  );
}

export function abrirBanco(caminho = CAMINHO_BANCO) {
  mkdirSync(dirname(caminho), { recursive: true });
  const db = new DatabaseSync(caminho);
  db.exec(ESQUEMA);
  return db;
}

/* ---------- funcionários e sessões ---------- */

export function criarFuncionario(db, { nome, email, papel = "funcionario", senha = null }) {
  const { hash, salt } = senha ? gerarHash(senha) : { hash: null, salt: null };
  const r = db
    .prepare("INSERT INTO funcionarios (nome, email, papel, senha_hash, senha_salt) VALUES (?,?,?,?,?)")
    .run(nome, email.toLowerCase(), papel, hash, salt);
  return Number(r.lastInsertRowid);
}

export function gerarHash(senha) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(senha, salt, 64).toString("hex");
  return { hash, salt };
}

export function definirSenha(db, funcionarioId, senha) {
  const { hash, salt } = gerarHash(senha);
  db.prepare("UPDATE funcionarios SET senha_hash = ?, senha_salt = ? WHERE id = ?").run(hash, salt, funcionarioId);
}

export function buscarFuncionarioPorEmail(db, email) {
  return db.prepare("SELECT * FROM funcionarios WHERE email = ? AND ativo = 1").get(String(email || "").toLowerCase());
}

export function funcionarioPorId(db, id) {
  return db.prepare("SELECT id, nome, email, papel FROM funcionarios WHERE id = ?").get(id);
}

export function conferirSenha(funcionario, senha) {
  if (!funcionario || !funcionario.senha_hash) return false;
  const esperado = Buffer.from(funcionario.senha_hash, "hex");
  const calculado = scryptSync(String(senha || ""), funcionario.senha_salt, 64);
  return esperado.length === calculado.length && timingSafeEqual(esperado, calculado);
}

export function criarSessao(db, funcionarioId, horas = 12) {
  const token = randomBytes(32).toString("hex");
  db.prepare("INSERT INTO sessoes (token, funcionario_id, expira_em) VALUES (?,?, datetime('now', ?))").run(
    token,
    funcionarioId,
    `+${horas} hours`
  );
  return token;
}

export function sessaoAtual(db, token) {
  if (!token) return null;
  return db
    .prepare(
      `SELECT s.token, f.id, f.nome, f.email, f.papel
         FROM sessoes s JOIN funcionarios f ON f.id = s.funcionario_id
        WHERE s.token = ? AND s.expira_em > datetime('now') AND f.ativo = 1`
    )
    .get(token);
}

export function encerrarSessao(db, token) {
  if (token) db.prepare("DELETE FROM sessoes WHERE token = ?").run(token);
}

/* ---------- categorias ---------- */

export function listarCategorias(db) {
  return db
    .prepare(
      `SELECT c.id, c.slug, c.nome,
              (SELECT COUNT(*) FROM produtos p WHERE p.categoria_id = c.id AND p.ativo = 1) AS produtos,
              (SELECT COUNT(*) FROM produtos p JOIN estoque e ON e.produto_id = p.id
                WHERE p.categoria_id = c.id AND p.ativo = 1 AND e.quantidade > 0) AS com_estoque
         FROM categorias c ORDER BY c.ordem, c.nome`
    )
    .all();
}

export function categoriaPorSlug(db, slug) {
  return db.prepare("SELECT * FROM categorias WHERE slug = ?").get(slug);
}

/* ---------- produtos ---------- */

const CAMPOS_PRODUTO = `
  p.id, p.slug, p.nome, p.codigo, p.preco_centavos, p.descricao, p.ativo,
  p.criado_em, p.atualizado_em,
  c.slug AS categoria_slug, c.nome AS categoria_nome,
  COALESCE(e.quantidade, 0) AS estoque,
  (SELECT i.id FROM imagens i WHERE i.produto_id = p.id ORDER BY i.ordem, i.id LIMIT 1) AS imagem_id,
  (SELECT COUNT(*) FROM imagens i WHERE i.produto_id = p.id) AS imagens
`;

export function listarProdutos(db, { categoria = null, busca = null, somenteAtivos = true, limite = 200 } = {}) {
  const onde = [];
  const params = [];
  if (somenteAtivos) onde.push("p.ativo = 1");
  if (categoria) {
    onde.push("c.slug = ?");
    params.push(categoria);
  }
  if (busca) {
    onde.push("(p.nome LIKE ? OR p.codigo LIKE ?)");
    params.push(`%${busca}%`, `%${busca}%`);
  }
  const sql = `SELECT ${CAMPOS_PRODUTO}
                 FROM produtos p
                 JOIN categorias c ON c.id = p.categoria_id
                 LEFT JOIN estoque e ON e.produto_id = p.id
                ${onde.length ? "WHERE " + onde.join(" AND ") : ""}
                ORDER BY c.ordem, p.preco_centavos, p.nome
                LIMIT ?`;
  return db.prepare(sql).all(...params, limite);
}

export function produtoPorSlug(db, slug) {
  return db
    .prepare(
      `SELECT ${CAMPOS_PRODUTO}
         FROM produtos p
         JOIN categorias c ON c.id = p.categoria_id
         LEFT JOIN estoque e ON e.produto_id = p.id
        WHERE p.slug = ? AND p.ativo = 1`
    )
    .get(slug);
}

export function produtoPorId(db, id) {
  return db
    .prepare(
      `SELECT ${CAMPOS_PRODUTO}
         FROM produtos p
         JOIN categorias c ON c.id = p.categoria_id
         LEFT JOIN estoque e ON e.produto_id = p.id
        WHERE p.id = ?`
    )
    .get(id);
}

export function criarProduto(db, { slug, nome, codigo, categoria_id, preco_centavos, descricao, ativo = 1, estoque = 0 }) {
  const r = db
    .prepare(
      `INSERT INTO produtos (slug, nome, codigo, categoria_id, preco_centavos, descricao, ativo)
       VALUES (?,?,?,?,?,?,?)`
    )
    .run(slug, nome, codigo || null, categoria_id, preco_centavos, descricao || "", ativo ? 1 : 0);
  const id = Number(r.lastInsertRowid);
  db.prepare("INSERT INTO estoque (produto_id, quantidade) VALUES (?,?)").run(id, Math.max(0, estoque | 0));
  return id;
}

export function atualizarProduto(db, id, { slug, nome, codigo, categoria_id, preco_centavos, descricao, ativo }) {
  db.prepare(
    `UPDATE produtos
        SET slug = ?, nome = ?, codigo = ?, categoria_id = ?, preco_centavos = ?, descricao = ?, ativo = ?,
            atualizado_em = datetime('now')
      WHERE id = ?`
  ).run(slug, nome, codigo || null, categoria_id, preco_centavos, descricao || "", ativo ? 1 : 0, id);
}

export function definirEstoque(db, produtoId, quantidade, funcionarioId = null, motivo = "ajuste manual") {
  const qtd = Math.max(0, Math.trunc(Number(quantidade) || 0));
  const antes = db.prepare("SELECT quantidade FROM estoque WHERE produto_id = ?").get(produtoId);
  db.prepare(
    `INSERT INTO estoque (produto_id, quantidade, atualizado_em, atualizado_por) VALUES (?,?, datetime('now'), ?)
     ON CONFLICT(produto_id) DO UPDATE
        SET quantidade = excluded.quantidade, atualizado_em = datetime('now'), atualizado_por = excluded.atualizado_por`
  ).run(produtoId, qtd, funcionarioId);
  db.prepare(
    "INSERT INTO movimentos_estoque (produto_id, delta, quantidade_apos, motivo, funcionario_id) VALUES (?,?,?,?,?)"
  ).run(produtoId, qtd - (antes ? antes.quantidade : 0), qtd, motivo, funcionarioId);
  return qtd;
}

export function movimentosDoProduto(db, produtoId, limite = 12) {
  return db
    .prepare(
      `SELECT m.*, f.nome AS funcionario
         FROM movimentos_estoque m LEFT JOIN funcionarios f ON f.id = m.funcionario_id
        WHERE m.produto_id = ? ORDER BY m.id DESC LIMIT ?`
    )
    .all(produtoId, limite);
}

export function resumoCatalogo(db) {
  return db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM produtos WHERE ativo = 1) AS produtos,
         (SELECT COUNT(*) FROM produtos p JOIN estoque e ON e.produto_id = p.id WHERE p.ativo = 1 AND e.quantidade > 0) AS com_estoque,
         (SELECT COUNT(*) FROM produtos p JOIN estoque e ON e.produto_id = p.id WHERE p.ativo = 1 AND e.quantidade = 0) AS sem_estoque,
         (SELECT COALESCE(SUM(e.quantidade),0) FROM produtos p JOIN estoque e ON e.produto_id = p.id WHERE p.ativo = 1) AS unidades,
         (SELECT COUNT(*) FROM imagens) AS imagens`
    )
    .get();
}

/* ---------- imagens (BLOB no banco) ---------- */

export function adicionarImagem(db, produtoId, { nome, mime, bytes, alt = "" }) {
  const ordem = db.prepare("SELECT COALESCE(MAX(ordem), -1) + 1 AS n FROM imagens WHERE produto_id = ?").get(produtoId).n;
  const r = db
    .prepare("INSERT INTO imagens (produto_id, nome, mime, bytes, alt, ordem) VALUES (?,?,?,?,?,?)")
    .run(produtoId, nome, mime, bytes, alt, ordem);
  return Number(r.lastInsertRowid);
}

export function listarImagens(db, produtoId) {
  return db
    .prepare("SELECT id, produto_id, nome, mime, alt, ordem FROM imagens WHERE produto_id = ? ORDER BY ordem, id")
    .all(produtoId);
}

export function obterImagem(db, id) {
  return db.prepare("SELECT id, mime, bytes, nome FROM imagens WHERE id = ?").get(id);
}

export function removerImagem(db, id) {
  db.prepare("DELETE FROM imagens WHERE id = ?").run(id);
}

/* ---------- clientes e sessões de cliente ---------- */

export function buscarClientePorEmail(db, email) {
  return db.prepare("SELECT * FROM clientes WHERE email = ?").get(String(email || "").toLowerCase());
}

export function clientePorId(db, id) {
  return db.prepare("SELECT id, nome, email, telefone, google_id, criado_em FROM clientes WHERE id = ?").get(id);
}

export function criarCliente(db, { nome, email, senha = null, google_id = null, telefone = "" }) {
  const { hash, salt } = senha ? gerarHash(senha) : { hash: null, salt: null };
  const r = db
    .prepare("INSERT INTO clientes (nome, email, senha_hash, senha_salt, google_id, telefone) VALUES (?,?,?,?,?,?)")
    .run(nome, String(email).toLowerCase(), hash, salt, google_id, telefone);
  return Number(r.lastInsertRowid);
}

export function definirSenhaCliente(db, clienteId, senha) {
  const { hash, salt } = gerarHash(senha);
  db.prepare("UPDATE clientes SET senha_hash = ?, senha_salt = ? WHERE id = ?").run(hash, salt, clienteId);
}

export function conferirSenhaCliente(cliente, senha) {
  if (!cliente || !cliente.senha_hash) return false;
  const esperado = Buffer.from(cliente.senha_hash, "hex");
  const calculado = scryptSync(String(senha || ""), cliente.senha_salt, 64);
  return esperado.length === calculado.length && timingSafeEqual(esperado, calculado);
}

export function criarSessaoCliente(db, clienteId, dias = 30) {
  const token = randomBytes(32).toString("hex");
  db.prepare("INSERT INTO sessoes_cliente (token, cliente_id, expira_em) VALUES (?,?, datetime('now', ?))").run(
    token,
    clienteId,
    `+${dias} days`
  );
  return token;
}

export function sessaoCliente(db, token) {
  if (!token) return null;
  return db
    .prepare(
      `SELECT s.token, c.id, c.nome, c.email, c.telefone
         FROM sessoes_cliente s JOIN clientes c ON c.id = s.cliente_id
        WHERE s.token = ? AND s.expira_em > datetime('now')`
    )
    .get(token);
}

export function encerrarSessaoCliente(db, token) {
  if (token) db.prepare("DELETE FROM sessoes_cliente WHERE token = ?").run(token);
}

/* ---------- carrinho ---------- */

export function carrinhoDoCliente(db, clienteId) {
  const achado = db.prepare("SELECT * FROM carrinhos WHERE cliente_id = ?").get(clienteId);
  if (achado) return achado;
  const r = db.prepare("INSERT INTO carrinhos (cliente_id) VALUES (?)").run(clienteId);
  return db.prepare("SELECT * FROM carrinhos WHERE id = ?").get(Number(r.lastInsertRowid));
}

export function carrinhoPorToken(db, token) {
  if (!token) return null;
  return db.prepare("SELECT * FROM carrinhos WHERE token = ?").get(token);
}

export function criarCarrinhoAnonimo(db, token) {
  db.prepare("INSERT INTO carrinhos (token) VALUES (?)").run(token);
  return carrinhoPorToken(db, token);
}

export function itensDoCarrinho(db, carrinhoId) {
  return db
    .prepare(
      `SELECT i.id, i.produto_id, i.quantidade, i.preco_centavos,
              p.nome, p.slug, p.ativo,
              COALESCE(e.quantidade, 0) AS estoque,
              (SELECT im.id FROM imagens im WHERE im.produto_id = p.id ORDER BY im.ordem, im.id LIMIT 1) AS imagem_id
         FROM carrinho_itens i
         JOIN produtos p ON p.id = i.produto_id
         LEFT JOIN estoque e ON e.produto_id = p.id
        WHERE i.carrinho_id = ?
        ORDER BY i.id`
    )
    .all(carrinhoId);
}

export function resumoCarrinho(db, carrinhoId) {
  const itens = itensDoCarrinho(db, carrinhoId);
  const subtotal = itens.reduce((s, i) => s + i.preco_centavos * i.quantidade, 0);
  const unidades = itens.reduce((s, i) => s + i.quantidade, 0);
  const frete = subtotal === 0 || subtotal >= 15000 ? 0 : 995;
  return { itens, subtotal, unidades, frete, total: subtotal + frete };
}

export function adicionarAoCarrinho(db, carrinhoId, produtoId, quantidade = 1) {
  const produto = db
    .prepare(
      `SELECT p.id, p.preco_centavos, COALESCE(e.quantidade,0) AS estoque
         FROM produtos p LEFT JOIN estoque e ON e.produto_id = p.id
        WHERE p.id = ? AND p.ativo = 1`
    )
    .get(produtoId);
  if (!produto) return { ok: false, motivo: "peça não encontrada" };
  if (produto.estoque <= 0) return { ok: false, motivo: "sem estoque" };
  const atual = db
    .prepare("SELECT quantidade FROM carrinho_itens WHERE carrinho_id = ? AND produto_id = ?")
    .get(carrinhoId, produtoId);
  const desejada = Math.min(produto.estoque, (atual ? atual.quantidade : 0) + Math.max(1, Math.trunc(quantidade)));
  db.prepare(
    `INSERT INTO carrinho_itens (carrinho_id, produto_id, quantidade, preco_centavos) VALUES (?,?,?,?)
     ON CONFLICT(carrinho_id, produto_id) DO UPDATE SET quantidade = excluded.quantidade`
  ).run(carrinhoId, produtoId, desejada, produto.preco_centavos);
  db.prepare("UPDATE carrinhos SET atualizado_em = datetime('now') WHERE id = ?").run(carrinhoId);
  return { ok: true, quantidade: desejada, limitado: desejada < (atual ? atual.quantidade : 0) + quantidade };
}

export function definirQuantidade(db, carrinhoId, produtoId, quantidade) {
  const qtd = Math.trunc(Number(quantidade) || 0);
  if (qtd <= 0) {
    db.prepare("DELETE FROM carrinho_itens WHERE carrinho_id = ? AND produto_id = ?").run(carrinhoId, produtoId);
    return { ok: true, removido: true };
  }
  const estoque = db.prepare("SELECT COALESCE(quantidade,0) n FROM estoque WHERE produto_id = ?").get(produtoId)?.n || 0;
  const final = Math.min(qtd, estoque);
  if (final <= 0) {
    db.prepare("DELETE FROM carrinho_itens WHERE carrinho_id = ? AND produto_id = ?").run(carrinhoId, produtoId);
    return { ok: true, removido: true };
  }
  db.prepare("UPDATE carrinho_itens SET quantidade = ? WHERE carrinho_id = ? AND produto_id = ?").run(final, carrinhoId, produtoId);
  return { ok: true, quantidade: final, limitado: final < qtd };
}

export function removerDoCarrinho(db, carrinhoId, produtoId) {
  db.prepare("DELETE FROM carrinho_itens WHERE carrinho_id = ? AND produto_id = ?").run(carrinhoId, produtoId);
}

export function esvaziarCarrinho(db, carrinhoId) {
  db.prepare("DELETE FROM carrinho_itens WHERE carrinho_id = ?").run(carrinhoId);
}

export function juntarCarrinhos(db, origemId, destinoId) {
  if (!origemId || !destinoId || origemId === destinoId) return;
  for (const item of itensDoCarrinho(db, origemId)) {
    adicionarAoCarrinho(db, destinoId, item.produto_id, item.quantidade);
  }
  db.prepare("DELETE FROM carrinhos WHERE id = ?").run(origemId);
}

/* ---------- pedidos e pagamentos ---------- */

export function criarPedido(db, { clienteId, itens, subtotal, frete, total, nome, email, telefone, cep, endereco }) {
  const numero = "SP-" + Date.now().toString(36).toUpperCase() + "-" + randomBytes(2).toString("hex").toUpperCase();
  const r = db
    .prepare(
      `INSERT INTO pedidos (numero, cliente_id, subtotal_centavos, frete_centavos, total_centavos, nome, email, telefone, cep, endereco)
       VALUES (?,?,?,?,?,?,?,?,?,?)`
    )
    .run(numero, clienteId, subtotal, frete, total, nome, email, telefone || "", cep || "", endereco || "");
  const id = Number(r.lastInsertRowid);
  const inserir = db.prepare(
    "INSERT INTO pedido_itens (pedido_id, produto_id, nome, preco_centavos, quantidade) VALUES (?,?,?,?,?)"
  );
  for (const i of itens) inserir.run(id, i.produto_id, i.nome, i.preco_centavos, i.quantidade);
  return db.prepare("SELECT * FROM pedidos WHERE id = ?").get(id);
}

export function pedidoPorNumero(db, numero) {
  return db.prepare("SELECT * FROM pedidos WHERE numero = ?").get(numero);
}

export function pedidoPorId(db, id) {
  return db.prepare("SELECT * FROM pedidos WHERE id = ?").get(id);
}

export function itensDoPedido(db, pedidoId) {
  return db.prepare("SELECT * FROM pedido_itens WHERE pedido_id = ? ORDER BY id").all(pedidoId);
}

export function pedidosDoCliente(db, clienteId) {
  return db.prepare("SELECT * FROM pedidos WHERE cliente_id = ? ORDER BY id DESC").all(clienteId);
}

export function pedidosRecentes(db, limite = 40) {
  return db
    .prepare(
      `SELECT p.*, (SELECT COUNT(*) FROM pedido_itens i WHERE i.pedido_id = p.id) AS itens
         FROM pedidos p ORDER BY p.id DESC LIMIT ?`
    )
    .all(limite);
}

export function registrarPagamento(db, { pedidoId, metodo, provedor, status, valor, referencia, detalhe, cartaoFinal, cartaoBandeira }) {
  const r = db
    .prepare(
      `INSERT INTO pagamentos (pedido_id, metodo, provedor, status, valor_centavos, referencia, detalhe, cartao_final, cartao_bandeira)
       VALUES (?,?,?,?,?,?,?,?,?)`
    )
    .run(pedidoId, metodo, provedor, status, valor, referencia, detalhe || "", cartaoFinal || null, cartaoBandeira || null);
  return db.prepare("SELECT * FROM pagamentos WHERE id = ?").get(Number(r.lastInsertRowid));
}

export function pagamentoPorReferencia(db, referencia) {
  return db.prepare("SELECT * FROM pagamentos WHERE referencia = ?").get(referencia);
}

export function pagamentosDoPedido(db, pedidoId) {
  return db.prepare("SELECT * FROM pagamentos WHERE pedido_id = ? ORDER BY id DESC").all(pedidoId);
}

export function atualizarStatusPagamento(db, id, status) {
  db.prepare("UPDATE pagamentos SET status = ?, atualizado_em = datetime('now') WHERE id = ?").run(status, id);
}

export function definirStatusPedido(db, pedidoId, status) {
  db.prepare("UPDATE pedidos SET status = ?, atualizado_em = datetime('now') WHERE id = ?").run(status, pedidoId);
}

export function baixarEstoqueDoPedido(db, pedidoId, funcionarioId = null) {
  const itens = itensDoPedido(db, pedidoId);
  for (const item of itens) {
    if (!item.produto_id) continue;
    const atual = db.prepare("SELECT quantidade FROM estoque WHERE produto_id = ?").get(item.produto_id);
    if (!atual) continue;
    definirEstoque(db, item.produto_id, Math.max(0, atual.quantidade - item.quantidade), funcionarioId, `pedido ${pedidoId}`);
  }
}

/* ---------- oauth ---------- */

export function criarEstadoOauth(db, estado) {
  db.prepare("INSERT INTO oauth_estados (estado) VALUES (?)").run(estado);
}

export function consumirEstadoOauth(db, estado) {
  const achado = db.prepare("SELECT estado FROM oauth_estados WHERE estado = ?").get(estado);
  if (!achado) return false;
  db.prepare("DELETE FROM oauth_estados WHERE estado = ?").run(estado);
  return true;
}

/* ---------- configurações (chaves e strings, sem tocar em arquivo) ---------- */

export function lerConfig(db, chave, padrao = "") {
  const achado = db.prepare("SELECT valor FROM configuracoes WHERE chave = ?").get(chave);
  return achado && achado.valor !== "" ? achado.valor : padrao;
}

export function gravarConfig(db, chave, valor) {
  db.prepare(
    `INSERT INTO configuracoes (chave, valor, atualizado_em) VALUES (?,?, datetime('now'))
     ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor, atualizado_em = datetime('now')`
  ).run(chave, String(valor ?? ""));
}

export function apagarConfig(db, chave) {
  db.prepare("DELETE FROM configuracoes WHERE chave = ?").run(chave);
}

export function listarConfig(db) {
  const mapa = {};
  for (const linha of db.prepare("SELECT chave, valor FROM configuracoes").all()) mapa[linha.chave] = linha.valor;
  return mapa;
}

/* ---------- equipe ---------- */

export function listarFuncionarios(db) {
  return db
    .prepare(
      `SELECT f.id, f.nome, f.email, f.papel, f.ativo, f.criado_em,
              (f.senha_hash IS NOT NULL) AS tem_senha
         FROM funcionarios f ORDER BY CASE f.papel WHEN 'chefe' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, f.nome`
    )
    .all();
}

export function definirPapel(db, funcionarioId, papel) {
  if (!["chefe", "admin", "funcionario"].includes(papel)) return false;
  db.prepare("UPDATE funcionarios SET papel = ? WHERE id = ?").run(papel, funcionarioId);
  return true;
}

export function definirAtivo(db, funcionarioId, ativo) {
  db.prepare("UPDATE funcionarios SET ativo = ? WHERE id = ?").run(ativo ? 1 : 0, funcionarioId);
}

/* ---------- semeadura ---------- */

function estoqueInicial(slug, indice) {
  if (indice % 9 === 4) return 0;
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return 1 + (h % 12);
}

export function semear(db, { silencioso = false } = {}) {
  const jaTem = db.prepare("SELECT COUNT(*) AS n FROM produtos").get().n;
  if (jaTem > 0) {
    if (!silencioso) console.log(`Catálogo já tem ${jaTem} produtos — nada a semear.`);
    return { semeado: false, produtos: jaTem };
  }

  const inserirCategoria = db.prepare("INSERT OR IGNORE INTO categorias (slug, nome, ordem) VALUES (?,?,?)");
  for (const [slug, nome, ordem] of CATEGORIAS) inserirCategoria.run(slug, nome, ordem);

  const idCategoria = new Map(db.prepare("SELECT id, slug FROM categorias").all().map((c) => [c.slug, c.id]));
  const mapaCategoria = { charm: "charms", bracelete: "braceletes" };

  const iniciais = JSON.parse(readFileSync(join(AQUI, "dados", "produtos-iniciais.json"), "utf8"));
  const inserirProduto = db.prepare(
    `INSERT INTO produtos (slug, nome, codigo, categoria_id, preco_centavos, descricao, ativo)
     VALUES (?,?,?,?,?,?,1)`
  );
  const inserirEstoque = db.prepare("INSERT INTO estoque (produto_id, quantidade) VALUES (?,?)");
  const inserirImagem = db.prepare("INSERT INTO imagens (produto_id, nome, mime, bytes, alt, ordem) VALUES (?,?,?,?,?,?)");

  const contadorFoto = { charm: 0, bracelete: 0 };
  let comFoto = 0;
  let comPlaceholder = 0;

  iniciais.forEach((item, indice) => {
    const catSlug = mapaCategoria[item.categoria] || "charms";
    const codigo = `SP-${String(indice + 1).padStart(3, "0")}`;
    const descricao =
      item.categoria === "charm"
        ? "Charm em prata 925 para bracelete Sirius Moments. Encaixa no fio sem ferramenta."
        : "Bracelete em prata 925 com fecho de segurança. Recebe charms e gravação.";
    const r = inserirProduto.run(item.slug, item.nome, codigo, idCategoria.get(catSlug), Math.round(item.preco * 100), descricao);
    const id = Number(r.lastInsertRowid);
    inserirEstoque.run(id, estoqueInicial(item.slug, indice));

    const lista = FOTOS[item.categoria] || [];
    const arquivo = lista.length ? lista[contadorFoto[item.categoria]++ % lista.length] : null;
    const caminho = arquivo ? join(AQUI, "assets", "fotos", arquivo) : null;
    if (caminho && existsSync(caminho)) {
      inserirImagem.run(id, arquivo, "image/jpeg", readFileSync(caminho), `${item.nome} — prata 925`, 0);
      comFoto++;
    } else {
      inserirImagem.run(id, `${item.slug}.svg`, "image/svg+xml", placeholderSvg(item.nome), `${item.nome} — sem foto`, 0);
      comPlaceholder++;
    }
  });

  const funcionarios = db.prepare("SELECT COUNT(*) AS n FROM funcionarios").get().n;
  if (funcionarios === 0) {
    for (const [nome, email, papel] of EQUIPE_INICIAL) {
      criarFuncionario(db, { nome, email, papel, senha: SENHA_INICIAL });
    }
  }

  const total = db.prepare("SELECT COUNT(*) AS n FROM produtos").get().n;
  if (!silencioso) {
    console.log(
      `Semeados ${total} produtos, ${comFoto} fotos e ${comPlaceholder} placeholders no banco, 3 funcionários com a senha inicial "${SENHA_INICIAL}".`
    );
  }
  return { semeado: true, produtos: total, imagens: comFoto + comPlaceholder };
}

if (process.argv[1] && process.argv[1].endsWith("banco.mjs")) {
  if (process.argv.includes("--zerar")) {
    for (const sufixo of ["", "-wal", "-shm"]) rmSync(CAMINHO_BANCO + sufixo, { force: true });
    console.log("Banco apagado.");
  }
  const db = abrirBanco();
  semear(db);

  const pedidoSenha = process.argv.find((a) => a.startsWith("--senha="));
  if (pedidoSenha) {
    const [email, senha] = pedidoSenha.slice("--senha=".length).split("=");
    if (!email || !senha || senha.length < 8) {
      console.error("Uso: node banco.mjs --senha=email@dominio.com=senhaCom8OuMais");
      process.exitCode = 1;
    } else {
      const f = buscarFuncionarioPorEmail(db, email);
      if (!f) {
        console.error(`Nenhum funcionário ativo com o e-mail ${email}.`);
        process.exitCode = 1;
      } else {
        definirSenha(db, f.id, senha);
        db.prepare("DELETE FROM sessoes WHERE funcionario_id = ?").run(f.id);
        console.log(`Senha de ${f.email} (${f.papel}) atualizada.`);
      }
    }
  }

  const equipe = db.prepare("SELECT email, papel, senha_hash IS NOT NULL AS tem_senha FROM funcionarios ORDER BY id").all();
  console.log("Equipe:");
  for (const f of equipe) console.log(`  ${f.email} · ${f.papel} · ${f.tem_senha ? "senha definida" : "sem senha"}`);
  console.log(resumoCatalogo(db));
  db.close();
}
