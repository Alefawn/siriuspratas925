/* Sirius Pratas — servidor do site, do catálogo e da área do funcionário.
 *
 *   node servidor.mjs            sobe em http://localhost:4600
 *   PORTA=8080 node servidor.mjs outra porta
 *
 * Rotas: / (página de vendas com a lista vinda do banco) · /catalogo ·
 * /catalogo/<slug> · /imagem/<id> · /admin (login) · /admin/painel ·
 * /admin/produto/<id> · /admin/estoque/<id> · /admin/produto/<id>/imagem
 */
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { extname, join, normalize, sep } from "node:path";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import {
  abrirBanco,
  semear,
  listarCategorias,
  listarProdutos,
  produtoPorSlug,
  produtoPorId,
  criarProduto,
  atualizarProduto,
  definirEstoque,
  movimentosDoProduto,
  resumoCatalogo,
  categoriaPorSlug,
  adicionarImagem,
  listarImagens,
  obterImagem,
  removerImagem,
  buscarFuncionarioPorEmail,
  criarFuncionario,
  conferirSenha,
  definirSenha,
  criarSessao,
  sessaoAtual,
  encerrarSessao,
  buscarClientePorEmail,
  clientePorId,
  criarCliente,
  conferirSenhaCliente,
  criarSessaoCliente,
  sessaoCliente,
  encerrarSessaoCliente,
  carrinhoDoCliente,
  carrinhoPorToken,
  criarCarrinhoAnonimo,
  resumoCarrinho,
  adicionarAoCarrinho,
  definirQuantidade,
  removerDoCarrinho,
  esvaziarCarrinho,
  juntarCarrinhos,
  criarPedido,
  pedidoPorNumero,
  itensDoPedido,
  pedidosDoCliente,
  pedidosRecentes,
  registrarPagamento,
  pagamentoPorReferencia,
  pagamentosDoPedido,
  atualizarStatusPagamento,
  definirStatusPedido,
  baixarEstoqueDoPedido,
  criarEstadoOauth,
  consumirEstadoOauth,
  listarFuncionarios,
  definirPapel,
  definirAtivo,
  lerConfig,
  gravarConfig,
  apagarConfig,
  listarConfig
} from "./banco.mjs";
import {
  paginaEntrarCliente,
  paginaConta,
  paginaCarrinho,
  paginaCheckout,
  paginaPedido,
  paginaEquipe
} from "./paginas-loja.mjs";
import { provedorAtual, listarProvedores, criarCobrancaPix, cobrarCartao, qrSvg, ErroPagamento } from "./pagamento.mjs";
import {
  esc,
  dinheiro,
  paginaCatalogo,
  paginaProduto,
  paginaLogin,
  paginaPainel,
  paginaProdutoAdmin,
  paginaConfig,
  paginaErro
} from "./paginas.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));

/* .env opcional na raiz do projeto: KEY=valor por linha, # comenta. */
function carregarEnv(caminho) {
  if (!existsSync(caminho)) return;
  for (const linha of readFileSync(caminho, "utf8").split(/\r?\n/)) {
    const limpa = linha.trim();
    if (!limpa || limpa.startsWith("#")) continue;
    const i = limpa.indexOf("=");
    if (i < 1) continue;
    const chave = limpa.slice(0, i).trim();
    let valor = limpa.slice(i + 1).trim();
    if ((valor.startsWith('"') && valor.endsWith('"')) || (valor.startsWith("'") && valor.endsWith("'"))) {
      valor = valor.slice(1, -1);
    }
    if (!(chave in process.env)) process.env[chave] = valor;
  }
}
carregarEnv(join(AQUI, ".env"));
const PORTA = Number(process.env.PORTA || 4600);
const COOKIE = "sp_sessao";
const COOKIE_CLIENTE = "sp_cliente";
const COOKIE_CARRINHO = "sp_carrinho";
const LIMITE_CORPO = 6 * 1024 * 1024;

const db = abrirBanco();
semear(db, { silencioso: true });

const MIMES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8"
};

const PUBLICOS = new Set([
  "index.html", "estilo.css", "estilo-catalogo.css", "sites-incriveis.css",
  "sites-incriveis.js", "cena.js", "assets", "favicon.ico"
]);

/* ---------- utilidades ---------- */

function enviar(res, codigo, corpo, cabecalhos = {}) {
  const buf = Buffer.isBuffer(corpo) ? corpo : Buffer.from(String(corpo), "utf8");
  res.writeHead(codigo, {
    "Content-Length": buf.length,
    "X-Content-Type-Options": "nosniff",
    ...cabecalhos
  });
  res.end(buf);
}

function html(res, codigo, corpo, cabecalhos = {}) {
  enviar(res, codigo, corpo, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    ...cabecalhos
  });
}

function redirecionar(res, destino, cabecalhos = {}) {
  res.writeHead(303, { Location: destino, "Cache-Control": "no-store", ...cabecalhos });
  res.end();
}

function lerCookies(req) {
  const bruto = req.headers.cookie || "";
  const mapa = new Map();
  for (const parte of bruto.split(";")) {
    const i = parte.indexOf("=");
    if (i > 0) mapa.set(parte.slice(0, i).trim(), decodeURIComponent(parte.slice(i + 1).trim()));
  }
  return mapa;
}

function csrfDe(token) {
  return createHash("sha256").update("csrf:" + token).digest("hex").slice(0, 32);
}

function sessao(req) {
  const token = lerCookies(req).get(COOKIE);
  const s = sessaoAtual(db, token);
  if (!s) return null;
  return { ...s, token, csrf: csrfDe(token) };
}

function lerCorpo(req, limite = LIMITE_CORPO) {
  return new Promise((resolve, reject) => {
    const partes = [];
    let total = 0;
    req.on("data", (c) => {
      total += c.length;
      if (total > limite) {
        reject(new Error("corpo grande demais"));
        req.destroy();
        return;
      }
      partes.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(partes)));
    req.on("error", reject);
  });
}

function formulario(buf, tipo) {
  const texto = buf.toString("utf8");
  const dados = new Map();
  if (tipo.includes("application/x-www-form-urlencoded")) {
    for (const [k, v] of new URLSearchParams(texto)) dados.set(k, v);
    return { dados, arquivo: null };
  }
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(tipo);
  if (!m) return { dados, arquivo: null };
  const limite = "--" + (m[1] || m[2]).trim();
  let arquivo = null;
  for (const bloco of texto.split(limite)) {
    const corte = bloco.indexOf("\r\n\r\n");
    if (corte < 0) continue;
    const cabecalhos = bloco.slice(0, corte);
    let conteudo = bloco.slice(corte + 4);
    if (conteudo.endsWith("\r\n")) conteudo = conteudo.slice(0, -2);
    const nome = /name="([^"]*)"/i.exec(cabecalhos);
    if (!nome) continue;
    const arquivoNome = /filename="([^"]*)"/i.exec(cabecalhos);
    if (arquivoNome) {
      if (!arquivoNome[1]) continue;
      const mime = (/content-type:\s*([^\r\n]+)/i.exec(cabecalhos) || [, "application/octet-stream"])[1].trim();
      arquivo = { campo: nome[1], nome: arquivoNome[1], mime, bytes: Buffer.from(conteudo, "utf8") };
    } else {
      dados.set(nome[1], Buffer.from(conteudo, "utf8").toString("utf8"));
    }
  }
  return { dados, arquivo };
}

function slugificar(texto) {
  return String(texto)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || "peca";
}

function slugUnico(base, ignorarId = null) {
  let slug = base;
  let n = 2;
  for (;;) {
    const achado = db.prepare("SELECT id FROM produtos WHERE slug = ?").get(slug);
    if (!achado || achado.id === ignorarId) return slug;
    slug = `${base}-${n++}`;
  }
}

function exigirSessao(req, res) {
  const s = sessao(req);
  if (!s) {
    redirecionar(res, "/admin?erro=" + encodeURIComponent("Entre com sua conta de funcionário."));
    return null;
  }
  return s;
}

function conferirCsrf(dados, s) {
  return dados.get("csrf") === s.csrf;
}

/* ---------- sessão de cliente e carrinho ---------- */

function clienteDaSessao(req) {
  return sessaoCliente(db, lerCookies(req).get(COOKIE_CLIENTE));
}

function contextoLoja(req, res) {
  const cookies = lerCookies(req);
  const cliente = sessaoCliente(db, cookies.get(COOKIE_CLIENTE));
  let carrinho = null;
  if (cliente) {
    carrinho = carrinhoDoCliente(db, cliente.id);
    const tokenAnon = cookies.get(COOKIE_CARRINHO);
    if (tokenAnon) {
      const anon = carrinhoPorToken(db, tokenAnon);
      if (anon && anon.id !== carrinho.id) {
        juntarCarrinhos(db, anon.id, carrinho.id);
        res.setHeader("Set-Cookie", `${COOKIE_CARRINHO}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
      }
    }
  } else {
    carrinho = carrinhoPorToken(db, cookies.get(COOKIE_CARRINHO));
    if (!carrinho) {
      const token = randomBytes(18).toString("hex");
      carrinho = criarCarrinhoAnonimo(db, token);
      res.setHeader("Set-Cookie", `${COOKIE_CARRINHO}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000`);
    }
  }
  const resumo = resumoCarrinho(db, carrinho.id);
  return { cliente, carrinho, resumo, loja: { carrinho: resumo.unidades, cliente } };
}

function exigirCliente(req, res, destino = "/checkout") {
  const cliente = clienteDaSessao(req);
  if (!cliente) {
    redirecionar(res, "/entrar?erro=" + encodeURIComponent("Entre na sua conta para continuar.") + "&proximo=" + encodeURIComponent(destino));
    return null;
  }
  return cliente;
}

function baseUrl(req) {
  const publico = lerConfig(db, "public_url", process.env.PUBLIC_URL || "");
  return (publico || `http://${req.headers.host || "localhost:" + PORTA}`).replace(/\/+$/, "");
}

/* Chaves e strings do Google: o que estiver no banco vence, o ambiente é reserva.
 * Nada de arquivo para editar — basta colar as duas strings em /admin/config. */
function configGoogle(req) {
  const clientId = lerConfig(db, "google_client_id", process.env.GOOGLE_CLIENT_ID || "");
  const clientSecret = lerConfig(db, "google_client_secret", process.env.GOOGLE_CLIENT_SECRET || "");
  return {
    clientId,
    clientSecret,
    configurado: Boolean(clientId && clientSecret),
    redirectUri: baseUrl(req) + "/entrar/google/retorno",
    origem: lerConfig(db, "google_client_id") ? "banco" : process.env.GOOGLE_CLIENT_ID ? "ambiente" : "nenhuma"
  };
}

function podeVerPedido(req, pedido) {
  if (sessao(req)) return true;
  const cliente = clienteDaSessao(req);
  return Boolean(cliente && pedido.cliente_id === cliente.id);
}

function concluirPedido(pedidoId) {
  definirStatusPedido(db, pedidoId, "pago");
  baixarEstoqueDoPedido(db, pedidoId);
}

/* ---------- página de vendas com a lista vinda do banco ---------- */

function listaDoBanco() {
  const produtos = listarProdutos(db, { somenteAtivos: true });
  const resumo = resumoCatalogo(db);
  if (!produtos.length) {
    return {
      resumo,
      itens: `<li class="item item-vazio" role="status"><span class="item-nome">Sem estoque — nenhuma peça cadastrada no catálogo.</span><span class="item-tipo">Consulta ao banco retornou 0 linhas</span><span class="item-preco">—</span></li>`
    };
  }
  const itens = produtos
    .map((p) => {
      const cat = p.categoria_slug === "braceletes" ? "bracelete" : "charm";
      const tipo = p.categoria_slug === "braceletes" ? "Bracelete" : "Charm";
      return `<li class="item${p.estoque > 0 ? "" : " item-sem"}" data-cat="${cat}" data-preco="${Math.round(
        p.preco_centavos / 100
      )}"><a href="/catalogo/${esc(p.slug)}"><span class="item-nome">${esc(p.nome)}</span><span class="item-tipo">${tipo}</span><span class="item-preco">${dinheiro(
        p.preco_centavos
      )}</span></a></li>`;
    })
    .join("\n        ");
  return { resumo, itens };
}

async function paginaInicial(res) {
  const bruto = await readFile(join(AQUI, "index.html"), "utf8");
  const { resumo, itens } = listaDoBanco();
  const comEstoque = resumo.com_estoque;
  const saida = bruto
    .replace(
      /<!-- lista:inicio -->[\s\S]*?<!-- lista:fim -->/,
      `<!-- lista:inicio -->\n        ${itens}\n        <!-- lista:fim -->`
    )
    .replace(
      /<!-- contagem:inicio -->[\s\S]*?<!-- contagem:fim -->/,
      `<!-- contagem:inicio -->${comEstoque} peças com estoque agora<!-- contagem:fim -->`
    )
    .replace(
      /<!-- total:inicio -->[\s\S]*?<!-- total:fim -->/,
      `<!-- total:inicio -->${resumo.produtos}<!-- total:fim -->`
    );
  html(res, 200, saida);
}

/* ---------- estáticos ---------- */

async function estatico(req, res, caminho) {
  const relativo = normalize(decodeURIComponent(caminho)).replace(/^([/\\])+/, "");
  const raiz = relativo.split(/[/\\]/)[0];
  if (!PUBLICOS.has(raiz)) return false;
  const alvo = join(AQUI, relativo);
  if (!alvo.startsWith(AQUI + sep)) return false;
  try {
    const info = await stat(alvo);
    if (!info.isFile()) return false;
    const corpo = await readFile(alvo);
    enviar(res, 200, corpo, {
      "Content-Type": MIMES[extname(alvo).toLowerCase()] || "application/octet-stream",
      "Cache-Control": extname(alvo) === ".html" ? "no-store" : "public, max-age=3600"
    });
    return true;
  } catch {
    return false;
  }
}

/* ---------- servidor ---------- */

const servidor = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const caminho = url.pathname.replace(/\/+$/, "") || "/";
  const metodo = req.method || "GET";

  try {
    if (metodo === "GET" && caminho === "/") return await paginaInicial(res);

    if (metodo === "GET" && caminho === "/catalogo") {
      const categoria = url.searchParams.get("categoria") || null;
      const busca = (url.searchParams.get("busca") || "").trim();
      const categorias = listarCategorias(db);
      const produtos = listarProdutos(db, { categoria, busca: busca || null });
      return html(
        res,
        200,
        paginaCatalogo({
          produtos,
          categorias,
          resumo: resumoCatalogo(db),
          categoriaAtual: categoria && categoriaPorSlug(db, categoria) ? categoria : null,
          busca,
          loja: contextoLoja(req, res).loja
        })
      );
    }

    if (metodo === "GET" && caminho.startsWith("/catalogo/")) {
      const slug = decodeURIComponent(caminho.slice("/catalogo/".length));
      const produto = produtoPorSlug(db, slug);
      if (!produto) return html(res, 404, paginaErro({ codigo: 404, mensagem: "Peça não encontrada no catálogo." }));
      const relacionados = listarProdutos(db, { categoria: produto.categoria_slug, limite: 5 })
        .filter((p) => p.id !== produto.id)
        .slice(0, 4);
      return html(
        res,
        200,
        paginaProduto({ produto, imagens: listarImagens(db, produto.id), relacionados, loja: contextoLoja(req, res).loja })
      );
    }

    if (metodo === "GET" && caminho.startsWith("/imagem/")) {
      const id = Number(caminho.slice("/imagem/".length));
      const img = Number.isInteger(id) ? obterImagem(db, id) : null;
      if (!img) return enviar(res, 404, "imagem não encontrada", { "Content-Type": "text/plain; charset=utf-8" });
      return enviar(res, 200, Buffer.from(img.bytes), {
        "Content-Type": img.mime,
        "Cache-Control": "public, max-age=86400",
        "Content-Disposition": `inline; filename="${encodeURIComponent(img.nome)}"`
      });
    }


    /* ----- loja: entrar, conta, carrinho, checkout e pedido ----- */

    if (metodo === "GET" && caminho === "/entrar") {
      const ctx = contextoLoja(req, res);
      if (ctx.cliente) return redirecionar(res, "/conta");
      return html(
        res,
        200,
        paginaEntrarCliente({
          modo: url.searchParams.get("modo") === "cadastrar" ? "cadastrar" : "entrar",
          erro: url.searchParams.get("erro") || "",
          aviso: url.searchParams.get("aviso") || "",
          email: url.searchParams.get("email") || "",
          nome: url.searchParams.get("nome") || "",
          google: configGoogle(req).configurado,
          loja: ctx.loja
        })
      );
    }

    if (metodo === "POST" && caminho === "/entrar") {
      const { dados } = formulario(await lerCorpo(req, 64 * 1024), req.headers["content-type"] || "");
      const email = (dados.get("email") || "").trim();
      const senha = dados.get("senha") || "";
      const cliente = buscarClientePorEmail(db, email);
      if (!cliente) {
        return redirecionar(res, "/entrar?erro=" + encodeURIComponent("E-mail não cadastrado. Crie uma conta.") + "&email=" + encodeURIComponent(email));
      }
      if (!cliente.senha_hash) {
        return redirecionar(res, "/entrar?erro=" + encodeURIComponent("Esta conta usa login do Google.") + "&email=" + encodeURIComponent(email));
      }
      if (!conferirSenhaCliente(cliente, senha)) {
        return redirecionar(res, "/entrar?erro=" + encodeURIComponent("Senha incorreta.") + "&email=" + encodeURIComponent(email));
      }
      const token = criarSessaoCliente(db, cliente.id);
      return redirecionar(res, "/conta?ok=" + encodeURIComponent("Bem-vindo de volta, " + cliente.nome.split(" ")[0] + "."), {
        "Set-Cookie": `${COOKIE_CLIENTE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000`
      });
    }

    if (metodo === "POST" && caminho === "/entrar/cadastrar") {
      const { dados } = formulario(await lerCorpo(req, 64 * 1024), req.headers["content-type"] || "");
      const nome = (dados.get("nome") || "").trim();
      const email = (dados.get("email") || "").trim();
      const senha = dados.get("senha") || "";
      if (!nome || !email) {
        return redirecionar(res, "/entrar?modo=cadastrar&erro=" + encodeURIComponent("Informe nome e e-mail."));
      }
      if (senha.length < 8) {
        return redirecionar(res, "/entrar?modo=cadastrar&erro=" + encodeURIComponent("A senha precisa de 8 caracteres ou mais.") + "&email=" + encodeURIComponent(email) + "&nome=" + encodeURIComponent(nome));
      }
      if (buscarClientePorEmail(db, email)) {
        return redirecionar(res, "/entrar?erro=" + encodeURIComponent("Este e-mail já tem conta. Entre com a senha.") + "&email=" + encodeURIComponent(email));
      }
      const id = criarCliente(db, { nome, email, senha });
      const token = criarSessaoCliente(db, id);
      return redirecionar(res, "/conta?ok=" + encodeURIComponent("Conta criada."), {
        "Set-Cookie": `${COOKIE_CLIENTE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000`
      });
    }

    if (metodo === "POST" && caminho === "/sair") {
      encerrarSessaoCliente(db, lerCookies(req).get(COOKIE_CLIENTE));
      return redirecionar(res, "/?ok=" + encodeURIComponent("Você saiu da conta."), {
        "Set-Cookie": `${COOKIE_CLIENTE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`
      });
    }

    if (metodo === "GET" && caminho === "/entrar/google") {
      const google = configGoogle(req);
      if (!google.configurado) {
        return redirecionar(res, "/entrar?erro=" + encodeURIComponent("Login com Google não configurado: cole as chaves em /admin/config."));
      }
      const estado = randomBytes(16).toString("hex");
      criarEstadoOauth(db, estado);
      const destino = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      destino.searchParams.set("client_id", google.clientId);
      destino.searchParams.set("redirect_uri", google.redirectUri);
      destino.searchParams.set("response_type", "code");
      destino.searchParams.set("scope", "openid email profile");
      destino.searchParams.set("state", estado);
      destino.searchParams.set("prompt", "select_account");
      return redirecionar(res, destino.toString());
    }

    if (metodo === "GET" && caminho === "/entrar/google/retorno") {
      const estado = url.searchParams.get("state") || "";
      const codigo = url.searchParams.get("code") || "";
      if (!consumirEstadoOauth(db, estado)) {
        return redirecionar(res, "/entrar?erro=" + encodeURIComponent("Estado do OAuth inválido ou expirado."));
      }
      if (!codigo) {
        return redirecionar(res, "/entrar?erro=" + encodeURIComponent("O Google não devolveu o código de autorização."));
      }
      const google = configGoogle(req);
      const resposta = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code: codigo,
          client_id: google.clientId,
          client_secret: google.clientSecret,
          redirect_uri: google.redirectUri,
          grant_type: "authorization_code"
        })
      });
      if (!resposta.ok) {
        return redirecionar(res, "/entrar?erro=" + encodeURIComponent("O Google recusou a troca do código."));
      }
      const tokens = await resposta.json();
      const partes = String(tokens.id_token || "").split(".");
      if (partes.length < 2) {
        return redirecionar(res, "/entrar?erro=" + encodeURIComponent("O Google não devolveu o id_token."));
      }
      let perfil = {};
      try {
        perfil = JSON.parse(Buffer.from(partes[1], "base64url").toString("utf8"));
      } catch {
        return redirecionar(res, "/entrar?erro=" + encodeURIComponent("Não foi possível ler o perfil do Google."));
      }
      if (!perfil.email) {
        return redirecionar(res, "/entrar?erro=" + encodeURIComponent("A conta do Google não trouxe e-mail."));
      }
      let cliente = db.prepare("SELECT * FROM clientes WHERE google_id = ?").get(perfil.sub);
      if (!cliente) cliente = buscarClientePorEmail(db, perfil.email);
      let id;
      if (cliente) {
        id = cliente.id;
        db.prepare("UPDATE clientes SET google_id = COALESCE(google_id, ?) WHERE id = ?").run(perfil.sub, id);
      } else {
        id = criarCliente(db, { nome: perfil.name || perfil.email.split("@")[0], email: perfil.email, google_id: perfil.sub });
      }
      const token = criarSessaoCliente(db, id);
      return redirecionar(res, "/conta?ok=" + encodeURIComponent("Entrou com o Google."), {
        "Set-Cookie": `${COOKIE_CLIENTE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000`
      });
    }

    if (metodo === "GET" && caminho === "/conta") {
      const cliente = exigirCliente(req, res, "/conta");
      if (!cliente) return;
      const ctx = contextoLoja(req, res);
      return html(
        res,
        200,
        paginaConta({
          cliente,
          pedidos: pedidosDoCliente(db, cliente.id),
          loja: ctx.loja,
          aviso: url.searchParams.get("ok") || "",
          erro: url.searchParams.get("erro") || ""
        })
      );
    }

    if (metodo === "GET" && caminho === "/carrinho") {
      const ctx = contextoLoja(req, res);
      return html(
        res,
        200,
        paginaCarrinho({
          resumo: ctx.resumo,
          loja: ctx.loja,
          aviso: url.searchParams.get("ok") || "",
          erro: url.searchParams.get("erro") || ""
        })
      );
    }

    if (metodo === "POST" && caminho === "/carrinho/adicionar") {
      const ctx = contextoLoja(req, res);
      const { dados } = formulario(await lerCorpo(req, 64 * 1024), req.headers["content-type"] || "");
      const produtoId = Number(dados.get("produto_id"));
      const quantidade = Number(dados.get("quantidade") || 1);
      const voltar = String(dados.get("voltar") || "/carrinho");
      const destino = voltar.startsWith("/") ? voltar : "/carrinho";
      const r = adicionarAoCarrinho(db, ctx.carrinho.id, produtoId, quantidade);
      if (!r.ok) {
        return redirecionar(res, destino + "?erro=" + encodeURIComponent(r.motivo === "sem estoque" ? "Esta peça está sem estoque." : "Peça não encontrada."));
      }
      const msg = r.limitado ? `Adicionado, limitado ao estoque (${r.quantidade}).` : "Adicionado ao carrinho.";
      return redirecionar(res, destino + "?ok=" + encodeURIComponent(msg));
    }

    if (metodo === "POST" && caminho === "/carrinho/quantidade") {
      const ctx = contextoLoja(req, res);
      const { dados } = formulario(await lerCorpo(req, 64 * 1024), req.headers["content-type"] || "");
      const r = definirQuantidade(db, ctx.carrinho.id, Number(dados.get("produto_id")), dados.get("quantidade"));
      const msg = r.removido ? "Peça removida." : r.limitado ? `Ajustado ao estoque (${r.quantidade}).` : "Quantidade atualizada.";
      return redirecionar(res, "/carrinho?ok=" + encodeURIComponent(msg));
    }

    if (metodo === "POST" && caminho === "/carrinho/remover") {
      const ctx = contextoLoja(req, res);
      const { dados } = formulario(await lerCorpo(req, 64 * 1024), req.headers["content-type"] || "");
      removerDoCarrinho(db, ctx.carrinho.id, Number(dados.get("produto_id")));
      return redirecionar(res, "/carrinho?ok=" + encodeURIComponent("Peça removida."));
    }

    if (metodo === "GET" && caminho === "/checkout") {
      const cliente = exigirCliente(req, res, "/checkout");
      if (!cliente) return;
      const ctx = contextoLoja(req, res);
      if (!ctx.resumo.itens.length) {
        return redirecionar(res, "/carrinho?erro=" + encodeURIComponent("O carrinho está vazio."));
      }
      return html(
        res,
        200,
        paginaCheckout({
          resumo: ctx.resumo,
          cliente,
          loja: ctx.loja,
          aviso: url.searchParams.get("ok") || "",
          erro: url.searchParams.get("erro") || ""
        })
      );
    }

    if (metodo === "POST" && caminho === "/checkout") {
      const cliente = exigirCliente(req, res, "/checkout");
      if (!cliente) return;
      const ctx = contextoLoja(req, res);
      const { dados } = formulario(await lerCorpo(req, 64 * 1024), req.headers["content-type"] || "");
      if (!ctx.resumo.itens.length) {
        return redirecionar(res, "/carrinho?erro=" + encodeURIComponent("O carrinho está vazio."));
      }
      const semEstoque = ctx.resumo.itens.filter((i) => i.quantidade > i.estoque);
      if (semEstoque.length) {
        return redirecionar(res, "/carrinho?erro=" + encodeURIComponent("Estoque mudou: " + semEstoque.map((i) => i.nome).join(", ")));
      }
      const pedido = criarPedido(db, {
        clienteId: cliente.id,
        itens: ctx.resumo.itens,
        subtotal: ctx.resumo.subtotal,
        frete: ctx.resumo.frete,
        total: ctx.resumo.total,
        nome: (dados.get("nome") || cliente.nome).trim(),
        email: (dados.get("email") || cliente.email).trim(),
        telefone: (dados.get("telefone") || "").trim(),
        cep: (dados.get("cep") || "").trim(),
        endereco: (dados.get("endereco") || "").trim()
      });
      esvaziarCarrinho(db, ctx.carrinho.id);
      return redirecionar(res, `/pedido/${pedido.numero}?ok=` + encodeURIComponent("Pedido criado. Escolha o pagamento."));
    }

    if (metodo === "GET" && /^\/pedido\/[A-Za-z0-9-]+$/.test(caminho)) {
      const numero = caminho.split("/").pop();
      const pedido = pedidoPorNumero(db, numero);
      if (!pedido || !podeVerPedido(req, pedido)) {
        return html(res, 404, paginaErro({ codigo: 404, mensagem: "Pedido não encontrado." }));
      }
      const pagamentos = pagamentosDoPedido(db, pedido.id);
      const pix = pagamentos.find((p) => p.metodo === "pix" && p.status === "pendente") || null;
      return html(
        res,
        200,
        paginaPedido({
          pedido,
          itens: itensDoPedido(db, pedido.id),
          pagamentos,
          pix,
          provedor: provedorAtual(),
          loja: contextoLoja(req, res).loja,
          aviso: url.searchParams.get("ok") || "",
          erro: url.searchParams.get("erro") || ""
        })
      );
    }

    if (metodo === "POST" && /^\/pedido\/[A-Za-z0-9-]+\/pix$/.test(caminho)) {
      const numero = caminho.split("/")[2];
      const pedido = pedidoPorNumero(db, numero);
      if (!pedido || !podeVerPedido(req, pedido)) {
        return html(res, 404, paginaErro({ codigo: 404, mensagem: "Pedido não encontrado." }));
      }
      if (pedido.status === "pago") return redirecionar(res, `/pedido/${numero}`);
      try {
        const cobranca = await criarCobrancaPix({ pedido, valorCentavos: pedido.total_centavos });
        registrarPagamento(db, {
          pedidoId: pedido.id,
          metodo: "pix",
          provedor: cobranca.provedor,
          status: "pendente",
          valor: pedido.total_centavos,
          referencia: cobranca.referencia,
          detalhe: cobranca.copiaECola
        });
        return redirecionar(res, `/pedido/${numero}?ok=` + encodeURIComponent("PIX gerado. " + cobranca.detalhe));
      } catch (erro) {
        if (erro instanceof ErroPagamento) {
          return redirecionar(res, `/pedido/${numero}?erro=` + encodeURIComponent(erro.message));
        }
        throw erro;
      }
    }

    if (metodo === "POST" && /^\/pedido\/[A-Za-z0-9-]+\/pix\/confirmar$/.test(caminho)) {
      const numero = caminho.split("/")[2];
      const pedido = pedidoPorNumero(db, numero);
      if (!pedido || !podeVerPedido(req, pedido)) {
        return html(res, 404, paginaErro({ codigo: 404, mensagem: "Pedido não encontrado." }));
      }
      const pix = pagamentosDoPedido(db, pedido.id).find((p) => p.metodo === "pix" && p.status === "pendente");
      if (!pix) return redirecionar(res, `/pedido/${numero}?erro=` + encodeURIComponent("Nenhum PIX pendente."));
      if (pix.provedor !== "simulado") {
        return redirecionar(res, `/pedido/${numero}?erro=` + encodeURIComponent("Este PIX só confirma pelo webhook do provedor."));
      }
      atualizarStatusPagamento(db, pix.id, "aprovado");
      concluirPedido(pedido.id);
      return redirecionar(res, `/pedido/${numero}?ok=` + encodeURIComponent("PIX confirmado no sandbox. Pedido pago."));
    }

    if (metodo === "POST" && /^\/pedido\/[A-Za-z0-9-]+\/cartao$/.test(caminho)) {
      const numero = caminho.split("/")[2];
      const pedido = pedidoPorNumero(db, numero);
      if (!pedido || !podeVerPedido(req, pedido)) {
        return html(res, 404, paginaErro({ codigo: 404, mensagem: "Pedido não encontrado." }));
      }
      if (pedido.status === "pago") return redirecionar(res, `/pedido/${numero}`);
      const { dados } = formulario(await lerCorpo(req, 64 * 1024), req.headers["content-type"] || "");
      try {
        const cobranca = await cobrarCartao({
          pedido,
          valorCentavos: pedido.total_centavos,
          cartao: {
            numero: dados.get("numero"),
            nome: dados.get("nome"),
            validade: dados.get("validade"),
            cvv: dados.get("cvv")
          }
        });
        registrarPagamento(db, {
          pedidoId: pedido.id,
          metodo: "cartao",
          provedor: cobranca.provedor,
          status: cobranca.status,
          valor: pedido.total_centavos,
          referencia: cobranca.referencia,
          detalhe: cobranca.detalhe,
          cartaoFinal: cobranca.cartaoFinal,
          cartaoBandeira: cobranca.cartaoBandeira
        });
        if (cobranca.status === "aprovado") {
          concluirPedido(pedido.id);
          return redirecionar(res, `/pedido/${numero}?ok=` + encodeURIComponent("Cartão aprovado. Pedido pago."));
        }
        return redirecionar(res, `/pedido/${numero}?erro=` + encodeURIComponent("Cartão recusado: " + cobranca.detalhe));
      } catch (erro) {
        if (erro instanceof ErroPagamento) {
          return redirecionar(res, `/pedido/${numero}?erro=` + encodeURIComponent(erro.message));
        }
        throw erro;
      }
    }

    if (metodo === "GET" && /^\/pagamento\/[A-Za-z0-9-]+\/qr\.svg$/.test(caminho)) {
      const referencia = caminho.split("/")[2];
      const pagamento = pagamentoPorReferencia(db, referencia);
      if (!pagamento || !pagamento.detalhe) {
        return enviar(res, 404, "qr não encontrado", { "Content-Type": "text/plain; charset=utf-8" });
      }
      const svg = await qrSvg(pagamento.detalhe);
      return enviar(res, 200, svg, { "Content-Type": "image/svg+xml", "Cache-Control": "no-store" });
    }

    if (metodo === "POST" && caminho.startsWith("/webhooks/pagamento/")) {
      const corpo = await lerCorpo(req, 256 * 1024);
      let aviso = {};
      try {
        aviso = JSON.parse(corpo.toString("utf8") || "{}");
      } catch {
        return enviar(res, 400, JSON.stringify({ erro: "json inválido" }), { "Content-Type": "application/json" });
      }
      const pagamento = pagamentoPorReferencia(db, String(aviso.referencia || ""));
      if (!pagamento) {
        return enviar(res, 404, JSON.stringify({ erro: "referência desconhecida" }), { "Content-Type": "application/json" });
      }
      const aprovado = ["aprovado", "approved", "paid", "succeeded"].includes(String(aviso.status || "").toLowerCase());
      atualizarStatusPagamento(db, pagamento.id, aprovado ? "aprovado" : "recusado");
      if (aprovado) concluirPedido(db.prepare("SELECT pedido_id FROM pagamentos WHERE id = ?").get(pagamento.id).pedido_id);
      return enviar(res, 200, JSON.stringify({ ok: true, status: aprovado ? "aprovado" : "recusado" }), {
        "Content-Type": "application/json"
      });
    }

    /* ----- área do funcionário ----- */


    if (metodo === "GET" && caminho === "/admin") {
      const s = sessao(req);
      if (s) return redirecionar(res, "/admin/painel");
      return html(
        res,
        200,
        paginaLogin({
          erro: url.searchParams.get("erro") || "",
          aviso: url.searchParams.get("aviso") || "",
          email: url.searchParams.get("email") || ""
        })
      );
    }

    if (metodo === "POST" && caminho === "/admin/entrar") {
      const { dados } = formulario(await lerCorpo(req, 64 * 1024), req.headers["content-type"] || "");
      const email = (dados.get("email") || "").trim();
      const senha = dados.get("senha") || "";
      const funcionario = buscarFuncionarioPorEmail(db, email);
      if (!funcionario) {
        return redirecionar(res, "/admin?erro=" + encodeURIComponent("E-mail não cadastrado para nenhum funcionário.") + "&email=" + encodeURIComponent(email));
      }
      if (!funcionario.senha_hash) {
        if (senha.length < 8) {
          return redirecionar(res, "/admin?erro=" + encodeURIComponent("Primeiro acesso: use uma senha com pelo menos 8 caracteres.") + "&email=" + encodeURIComponent(email));
        }
        definirSenha(db, funcionario.id, senha);
      } else if (!conferirSenha(funcionario, senha)) {
        return redirecionar(res, "/admin?erro=" + encodeURIComponent("Senha incorreta.") + "&email=" + encodeURIComponent(email));
      }
      const token = criarSessao(db, funcionario.id);
      return redirecionar(res, "/admin/painel?ok=" + encodeURIComponent("Bem-vindo, " + funcionario.nome + "."), {
        "Set-Cookie": `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=43200`
      });
    }

    if (metodo === "POST" && caminho === "/admin/sair") {
      const token = lerCookies(req).get(COOKIE);
      encerrarSessao(db, token);
      return redirecionar(res, "/admin?aviso=" + encodeURIComponent("Sessão encerrada."), {
        "Set-Cookie": `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`
      });
    }

    if (metodo === "GET" && caminho === "/admin/painel") {
      const s = exigirSessao(req, res);
      if (!s) return;
      return html(
        res,
        200,
        paginaPainel({
          funcionario: s,
          produtos: listarProdutos(db, { somenteAtivos: false, limite: 500 }),
          resumo: resumoCatalogo(db),
          categorias: listarCategorias(db),
          pedidos: pedidosRecentes(db),
          aviso: url.searchParams.get("ok") || "",
          erro: url.searchParams.get("erro") || ""
        })
      );
    }

    if (metodo === "GET" && /^\/admin\/produto\/\d+$/.test(caminho)) {
      const s = exigirSessao(req, res);
      if (!s) return;
      const id = Number(caminho.split("/").pop());
      const produto = produtoPorId(db, id);
      if (!produto) return html(res, 404, paginaErro({ codigo: 404, mensagem: "Peça não encontrada." }));
      return html(
        res,
        200,
        paginaProdutoAdmin({
          funcionario: s,
          produto,
          categorias: listarCategorias(db),
          imagens: listarImagens(db, id),
          movimentos: movimentosDoProduto(db, id),
          aviso: url.searchParams.get("ok") || "",
          erro: url.searchParams.get("erro") || ""
        })
      );
    }

    if (metodo === "POST" && caminho === "/admin/produto/novo") {
      const s = exigirSessao(req, res);
      if (!s) return;
      const { dados, arquivo } = formulario(await lerCorpo(req), req.headers["content-type"] || "");
      if (!conferirCsrf(dados, s)) return redirecionar(res, "/admin/painel?erro=" + encodeURIComponent("Sessão expirada, tente de novo."));
      const nome = (dados.get("nome") || "").trim();
      const categoriaId = Number(dados.get("categoria_id"));
      const preco = Number(String(dados.get("preco") || "").replace(",", "."));
      const estoque = Number(dados.get("estoque") || 0);
      if (!nome || !categoriaId || !Number.isFinite(preco) || preco < 0) {
        return redirecionar(res, "/admin/painel?erro=" + encodeURIComponent("Preencha nome, categoria e preço."));
      }
      const id = criarProduto(db, {
        slug: slugUnico(slugificar(nome)),
        nome,
        categoria_id: categoriaId,
        preco_centavos: Math.round(preco * 100),
        descricao: "",
        estoque: Math.max(0, Math.trunc(estoque))
      });
      const aceitos = ["image/jpeg", "image/png", "image/webp"];
      if (arquivo && aceitos.includes(arquivo.mime)) {
        adicionarImagem(db, id, {
          nome: arquivo.nome.slice(0, 120),
          mime: arquivo.mime,
          bytes: arquivo.bytes,
          alt: nome
        });
        return redirecionar(res, `/admin/produto/${id}?ok=` + encodeURIComponent("Peça cadastrada com foto."));
      }
      return redirecionar(res, `/admin/produto/${id}?ok=` + encodeURIComponent("Peça cadastrada. Envie a foto abaixo."));
    }

    if (metodo === "POST" && /^\/admin\/produto\/\d+$/.test(caminho)) {
      const s = exigirSessao(req, res);
      if (!s) return;
      const id = Number(caminho.split("/").pop());
      const { dados } = formulario(await lerCorpo(req, 64 * 1024), req.headers["content-type"] || "");
      if (!conferirCsrf(dados, s)) return redirecionar(res, `/admin/produto/${id}?erro=` + encodeURIComponent("Sessão expirada, tente de novo."));
      const nome = (dados.get("nome") || "").trim();
      const categoriaId = Number(dados.get("categoria_id"));
      const preco = Number(String(dados.get("preco") || "").replace(",", "."));
      if (!nome || !categoriaId || !Number.isFinite(preco) || preco < 0) {
        return redirecionar(res, `/admin/produto/${id}?erro=` + encodeURIComponent("Preencha nome, categoria e preço."));
      }
      atualizarProduto(db, id, {
        slug: slugUnico(slugificar(dados.get("slug") || nome), id),
        nome,
        codigo: (dados.get("codigo") || "").trim(),
        categoria_id: categoriaId,
        preco_centavos: Math.round(preco * 100),
        descricao: (dados.get("descricao") || "").trim(),
        ativo: dados.get("ativo") === "1"
      });
      return redirecionar(res, `/admin/produto/${id}?ok=` + encodeURIComponent("Dados salvos."));
    }

    if (metodo === "POST" && /^\/admin\/estoque\/\d+$/.test(caminho)) {
      const s = exigirSessao(req, res);
      if (!s) return;
      const id = Number(caminho.split("/").pop());
      const { dados } = formulario(await lerCorpo(req, 64 * 1024), req.headers["content-type"] || "");
      const voltar = req.headers.referer && req.headers.referer.includes("/admin/produto/") ? `/admin/produto/${id}` : "/admin/painel";
      if (!conferirCsrf(dados, s)) return redirecionar(res, `${voltar}?erro=` + encodeURIComponent("Sessão expirada, tente de novo."));
      const qtd = definirEstoque(db, id, dados.get("quantidade"), s.id, (dados.get("motivo") || "ajuste manual").slice(0, 80));
      return redirecionar(res, `${voltar}?ok=` + encodeURIComponent(`Estoque atualizado para ${qtd}.`));
    }

    if (metodo === "POST" && /^\/admin\/produto\/\d+\/imagem$/.test(caminho)) {
      const s = exigirSessao(req, res);
      if (!s) return;
      const id = Number(caminho.split("/")[3]);
      const { dados, arquivo } = formulario(await lerCorpo(req), req.headers["content-type"] || "");
      if (!conferirCsrf(dados, s)) return redirecionar(res, `/admin/produto/${id}?erro=` + encodeURIComponent("Sessão expirada, tente de novo."));
      const aceitos = ["image/jpeg", "image/png", "image/webp"];
      if (!arquivo || !aceitos.includes(arquivo.mime)) {
        return redirecionar(res, `/admin/produto/${id}?erro=` + encodeURIComponent("Envie um arquivo JPG, PNG ou WebP."));
      }
      adicionarImagem(db, id, {
        nome: arquivo.nome.slice(0, 120),
        mime: arquivo.mime,
        bytes: arquivo.bytes,
        alt: (dados.get("alt") || "").slice(0, 140)
      });
      return redirecionar(res, `/admin/produto/${id}?ok=` + encodeURIComponent("Imagem gravada no banco."));
    }

    if (metodo === "POST" && /^\/admin\/imagem\/\d+\/remover$/.test(caminho)) {
      const s = exigirSessao(req, res);
      if (!s) return;
      const id = Number(caminho.split("/")[3]);
      const { dados } = formulario(await lerCorpo(req, 64 * 1024), req.headers["content-type"] || "");
      const img = obterImagem(db, id);
      const produtoId = img ? db.prepare("SELECT produto_id FROM imagens WHERE id = ?").get(id).produto_id : null;
      if (conferirCsrf(dados, s)) removerImagem(db, id);
      return redirecionar(res, produtoId ? `/admin/produto/${produtoId}?ok=` + encodeURIComponent("Imagem removida.") : "/admin/painel");
    }


    if (metodo === "GET" && caminho === "/admin/equipe") {
      const s = exigirSessao(req, res);
      if (!s) return;
      if (s.papel !== "chefe") {
        return redirecionar(res, "/admin/painel?erro=" + encodeURIComponent("Só o chefe administra a equipe."));
      }
      return html(
        res,
        200,
        paginaEquipe({
          funcionario: s,
          equipe: listarFuncionarios(db),
          loja: contextoLoja(req, res).loja,
          aviso: url.searchParams.get("ok") || "",
          erro: url.searchParams.get("erro") || ""
        })
      );
    }

    if (metodo === "POST" && caminho === "/admin/equipe/novo") {
      const s = exigirSessao(req, res);
      if (!s) return;
      if (s.papel !== "chefe") return redirecionar(res, "/admin/painel?erro=" + encodeURIComponent("Só o chefe administra a equipe."));
      const { dados } = formulario(await lerCorpo(req, 64 * 1024), req.headers["content-type"] || "");
      if (!conferirCsrf(dados, s)) return redirecionar(res, "/admin/equipe?erro=" + encodeURIComponent("Sessão expirada, tente de novo."));
      const nome = (dados.get("nome") || "").trim();
      const email = (dados.get("email") || "").trim();
      const papel = dados.get("papel") || "funcionario";
      if (!nome || !email) return redirecionar(res, "/admin/equipe?erro=" + encodeURIComponent("Informe nome e e-mail."));
      if (buscarFuncionarioPorEmail(db, email)) {
        return redirecionar(res, "/admin/equipe?erro=" + encodeURIComponent("Este e-mail já está na equipe."));
      }
      criarFuncionario(db, { nome, email, papel });
      return redirecionar(res, "/admin/equipe?ok=" + encodeURIComponent("Funcionário cadastrado. A senha é criada no primeiro acesso."));
    }

    if (metodo === "POST" && /^\/admin\/equipe\/\d+\/papel$/.test(caminho)) {
      const s = exigirSessao(req, res);
      if (!s) return;
      if (s.papel !== "chefe") return redirecionar(res, "/admin/painel?erro=" + encodeURIComponent("Só o chefe administra a equipe."));
      const id = Number(caminho.split("/")[3]);
      const { dados } = formulario(await lerCorpo(req, 64 * 1024), req.headers["content-type"] || "");
      if (!conferirCsrf(dados, s)) return redirecionar(res, "/admin/equipe?erro=" + encodeURIComponent("Sessão expirada, tente de novo."));
      if (id === s.id) return redirecionar(res, "/admin/equipe?erro=" + encodeURIComponent("Você não muda o próprio papel."));
      definirPapel(db, id, dados.get("papel"));
      return redirecionar(res, "/admin/equipe?ok=" + encodeURIComponent("Papel atualizado."));
    }

    if (metodo === "POST" && /^\/admin\/equipe\/\d+\/ativo$/.test(caminho)) {
      const s = exigirSessao(req, res);
      if (!s) return;
      if (s.papel !== "chefe") return redirecionar(res, "/admin/painel?erro=" + encodeURIComponent("Só o chefe administra a equipe."));
      const id = Number(caminho.split("/")[3]);
      const { dados } = formulario(await lerCorpo(req, 64 * 1024), req.headers["content-type"] || "");
      if (!conferirCsrf(dados, s)) return redirecionar(res, "/admin/equipe?erro=" + encodeURIComponent("Sessão expirada, tente de novo."));
      if (id === s.id) return redirecionar(res, "/admin/equipe?erro=" + encodeURIComponent("Você não desativa a própria conta."));
      definirAtivo(db, id, dados.get("ativo") === "1");
      return redirecionar(res, "/admin/equipe?ok=" + encodeURIComponent("Situação atualizada."));
    }

    if (metodo === "POST" && /^\/admin\/pedido\/\d+\/enviado$/.test(caminho)) {
      const s = exigirSessao(req, res);
      if (!s) return;
      const id = Number(caminho.split("/")[3]);
      const { dados } = formulario(await lerCorpo(req, 64 * 1024), req.headers["content-type"] || "");
      if (!conferirCsrf(dados, s)) return redirecionar(res, "/admin/painel?erro=" + encodeURIComponent("Sessão expirada, tente de novo."));
      definirStatusPedido(db, id, "enviado");
      return redirecionar(res, "/admin/painel?ok=" + encodeURIComponent("Pedido marcado como enviado."));
    }

    if (metodo === "GET" && caminho === "/admin/config") {
      const s = exigirSessao(req, res);
      if (!s) return;
      if (s.papel !== "chefe") {
        return redirecionar(res, "/admin/painel?erro=" + encodeURIComponent("Só o chefe vê as configurações."));
      }
      const google = configGoogle(req);
      return html(
        res,
        200,
        paginaConfig({
          funcionario: s,
          google: { ...google, publicUrl: lerConfig(db, "public_url", process.env.PUBLIC_URL || "") },
          pagamento: { ...provedorAtual(), provedores: listarProvedores() },
          aviso: url.searchParams.get("ok") || "",
          erro: url.searchParams.get("erro") || ""
        })
      );
    }

    if (metodo === "POST" && caminho === "/admin/config/google") {
      const s = exigirSessao(req, res);
      if (!s) return;
      if (s.papel !== "chefe") return redirecionar(res, "/admin/painel?erro=" + encodeURIComponent("Só o chefe muda as configurações."));
      const { dados } = formulario(await lerCorpo(req, 64 * 1024), req.headers["content-type"] || "");
      if (!conferirCsrf(dados, s)) return redirecionar(res, "/admin/config?erro=" + encodeURIComponent("Sessão expirada, tente de novo."));
      const clientId = (dados.get("client_id") || "").trim();
      const clientSecret = (dados.get("client_secret") || "").trim();
      const publicUrl = (dados.get("public_url") || "").trim();
      if (clientId) gravarConfig(db, "google_client_id", clientId);
      else apagarConfig(db, "google_client_id");
      if (clientSecret) gravarConfig(db, "google_client_secret", clientSecret);
      if (publicUrl) gravarConfig(db, "public_url", publicUrl.replace(/\/+$/, ""));
      else apagarConfig(db, "public_url");
      const agora = configGoogle(req);
      return redirecionar(
        res,
        "/admin/config?ok=" +
          encodeURIComponent(agora.configurado ? "Chaves salvas. O botão do Google já está ativo." : "Salvo, mas ainda falta uma das duas chaves.")
      );
    }

    if (metodo === "POST" && caminho === "/admin/config/google/limpar") {
      const s = exigirSessao(req, res);
      if (!s) return;
      if (s.papel !== "chefe") return redirecionar(res, "/admin/painel?erro=" + encodeURIComponent("Só o chefe muda as configurações."));
      const { dados } = formulario(await lerCorpo(req, 64 * 1024), req.headers["content-type"] || "");
      if (!conferirCsrf(dados, s)) return redirecionar(res, "/admin/config?erro=" + encodeURIComponent("Sessão expirada, tente de novo."));
      apagarConfig(db, "google_client_id");
      apagarConfig(db, "google_client_secret");
      return redirecionar(res, "/admin/config?ok=" + encodeURIComponent("Chaves do banco apagadas."));
    }

    if (metodo === "GET" && (await estatico(req, res, caminho))) return;


    return html(res, 404, paginaErro({ codigo: 404, mensagem: "Página não encontrada." }));
  } catch (erro) {
    console.error(erro);
    if (!res.headersSent) html(res, 500, paginaErro({ codigo: 500, mensagem: "Algo falhou no servidor." }));
    else res.end();
  }
});

servidor.listen(PORTA, () => {
  const r = resumoCatalogo(db);
  console.log(`Sirius Pratas em http://localhost:${PORTA}`);
  console.log(`Catálogo: ${r.produtos} peças · ${r.com_estoque} com estoque · ${r.sem_estoque} sem estoque · ${r.imagens} imagens no banco`);
  console.log(`Área do funcionário: http://localhost:${PORTA}/admin`);
});
