/* Sirius Pratas — páginas geradas no servidor a partir do banco.
 * Catálogo, ficha de produto e área do funcionário. Sem framework, sem build.
 */

export function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function dinheiro(centavos) {
  return "$" + (Number(centavos || 0) / 100).toFixed(2);
}

const CATEGORIAS_NAV = [
  ["charms", "Charms"],
  ["braceletes", "Braceletes"],
  ["aneis", "Anéis"],
  ["colares", "Colares"],
  ["brincos", "Brincos"],
  ["gravacao", "Gravação"],
  ["presentes", "Presentes"]
];

export function topo(ativo = "", opcoes = {}) {
  const links = CATEGORIAS_NAV.map(
    ([slug, nome]) =>
      `<a href="/catalogo?categoria=${slug}"${ativo === slug ? ' aria-current="page"' : ""}>${nome}</a>`
  ).join("");
  const unidades = Number(opcoes.carrinho || 0);
  const cliente = opcoes.cliente || null;
  return `<header class="topo esta-preso">
  <div class="topo-linha">
    <a class="marca" href="/" aria-label="Sirius Pratas — início">
      <img class="marca-logo" src="/assets/sirius-logo.svg" alt="Sirius" width="300" height="62">
      <span class="marca-fio" aria-hidden="true"></span>
      <span class="marca-nome">Sirius<br>Pratas</span>
    </a>
    <nav class="nav" aria-label="Categorias">${links}</nav>
    <div class="topo-acoes">
      <a class="carrinho-link" href="/carrinho" aria-label="Carrinho, ${unidades} ${unidades === 1 ? "peça" : "peças"}">Carrinho<span class="carrinho-conta" data-carrinho-conta>${unidades}</span></a>
      <a class="conta-link" href="${cliente ? "/conta" : "/entrar"}">${cliente ? esc(cliente.nome.split(" ")[0]) : "Entrar"}</a>
      <a class="botao botao-topo" href="/catalogo">Catálogo</a>
    </div>
  </div>
</header>`;
}

export function rodape() {
  return `<footer class="rodape">
  <div class="rodape-grade">
    <div class="rodape-marca">
      <img src="/assets/sirius-logo.svg" alt="Sirius" width="300" height="62" loading="lazy">
      <p>Sirius Pratas · prata 925 · catálogo próprio</p>
    </div>
    <nav aria-label="Catálogo">
      <h3>Catálogo</h3>
      ${CATEGORIAS_NAV.map(([slug, nome]) => `<a href="/catalogo?categoria=${slug}">${nome}</a>`).join("")}
    </nav>
    <nav aria-label="Loja">
      <h3>Loja</h3>
      <a href="/catalogo">Todas as peças</a>
      <a href="/#precos">Faixas de preço</a>
      <a href="/catalogo?categoria=gravacao">Gravação</a>
    </nav>
    <nav aria-label="Equipe">
      <h3>Equipe</h3>
      <a href="/admin">Área do funcionário</a>
    </nav>
  </div>
  <div class="rodape-fim">
    <p>© Sirius Pratas 2026</p>
    <nav aria-label="Legal">
      <a href="/catalogo">Catálogo</a>
      <a href="/admin">Funcionário</a>
    </nav>
    <p class="rodape-local">United States · English</p>
  </div>
</footer>`;
}

export function documento({ titulo, descricao = "", corpo, extraCabeca = "" }) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descricao)}">
<link rel="icon" href="/assets/sirius-logo.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/fontes/fontes.css">
<link rel="stylesheet" href="/sites-incriveis.css">
<link rel="stylesheet" href="/estilo.css">
<link rel="stylesheet" href="/estilo-catalogo.css">
${extraCabeca}
</head>
<body>
${corpo}
</body>
</html>`;
}

export function seloEstoque(quantidade) {
  if (quantidade > 0) {
    return `<span class="selo selo-tem">${quantidade} em estoque</span>`;
  }
  return `<span class="selo selo-sem">Sem estoque</span>`;
}

export function cartao(produto) {
  const imagem = produto.imagem_id
    ? `<img src="/imagem/${produto.imagem_id}" alt="${esc(produto.nome)}" loading="lazy" width="640" height="640">`
    : `<span class="cartao-vazio">sem foto</span>`;
  return `<li class="cartao${produto.estoque > 0 ? "" : " cartao-sem"}">
  <a href="/catalogo/${esc(produto.slug)}">
    <figure class="cartao-figura">${imagem}</figure>
    <p class="cartao-cat">${esc(produto.categoria_nome)}</p>
    <h3 class="cartao-nome">${esc(produto.nome)}</h3>
    <p class="cartao-linha"><span class="cartao-preco">${dinheiro(produto.preco_centavos)}</span>${seloEstoque(produto.estoque)}</p>
  </a>
</li>`;
}

export function paginaCatalogo({ produtos, categorias, resumo, categoriaAtual = null, busca = "", loja = {} }) {
  const atual = categorias.find((c) => c.slug === categoriaAtual) || null;
  const titulo = atual ? `${atual.nome} — Catálogo Sirius Pratas` : "Catálogo — Sirius Pratas";
  const filtros = [
    `<a class="filtro${!categoriaAtual ? " esta-ativo" : ""}" href="/catalogo">Todas <b>${resumo.produtos}</b></a>`,
    ...categorias.map(
      (c) =>
        `<a class="filtro${categoriaAtual === c.slug ? " esta-ativo" : ""}" href="/catalogo?categoria=${c.slug}">${esc(
          c.nome
        )} <b>${c.com_estoque}</b></a>`
    )
  ].join("");

  const vazio = `<div class="vazio" role="status">
      <p class="vazio-selo">Sem estoque</p>
      <h2 class="vazio-titulo">${
        atual ? `Nenhuma peça de ${esc(atual.nome)} disponível agora.` : "Nenhuma peça disponível agora."
      }</h2>
      <p class="vazio-texto">Consulta ao banco: <code>SELECT COUNT(*) FROM produtos … WHERE estoque &gt; 0</code> retornou <b>0</b> para ${
        atual ? `a categoria <b>${esc(atual.nome)}</b>` : "o catálogo inteiro"
      }. O balcão repõe o estoque e a página volta sozinha.</p>
      <p class="vazio-acoes"><a class="botao" href="/catalogo">Ver todas as peças</a> <a class="ligacao" href="/admin">Área do funcionário</a></p>
    </div>`;

  return documento({
    titulo,
    descricao: "Catálogo de prata 925 com estoque conferido no banco a cada visita.",
    corpo: `${topo(categoriaAtual, loja)}
<main class="pagina">
  <section class="pagina-cabeca">
    <p class="olho">Catálogo · estoque ao vivo</p>
    <h1 class="titulo-2">${atual ? esc(atual.nome) : "Todas as peças"}</h1>
    <p class="corpo pagina-sub">${resumo.produtos} peças cadastradas · ${resumo.com_estoque} com estoque · ${resumo.sem_estoque} sem estoque · ${resumo.unidades} unidades no balcão.</p>
    <form class="busca" method="get" action="/catalogo" role="search">
      ${categoriaAtual ? `<input type="hidden" name="categoria" value="${esc(categoriaAtual)}">` : ""}
      <input type="search" name="busca" value="${esc(busca)}" placeholder="Buscar por nome ou código" aria-label="Buscar peça">
      <button class="botao" type="submit">Buscar</button>
    </form>
    <nav class="filtros" aria-label="Filtrar por categoria">${filtros}</nav>
  </section>
  ${produtos.length ? `<ul class="grade-catalogo">${produtos.map(cartao).join("")}</ul>` : vazio}
</main>
${rodape()}`,
    extraCabeca: ""
  });
}

export function paginaProduto({ produto, imagens, relacionados, loja = {} }) {
  const capa = imagens[0];
  const galeria = imagens.length
    ? `<div class="ficha-galeria">${imagens
        .map(
          (i, n) =>
            `<img src="/imagem/${i.id}" alt="${esc(i.alt || produto.nome)}"${n === 0 ? "" : ' loading="lazy"'} width="640" height="640">`
        )
        .join("")}</div>`
    : `<div class="ficha-galeria ficha-sem-foto"><span>sem foto cadastrada</span></div>`;

  const semEstoque = `<div class="aviso-estoque" role="status">
      <p class="aviso-selo">Sem estoque</p>
      <p>Consulta ao banco: <code>SELECT quantidade FROM estoque WHERE produto_id = ${produto.id}</code> retornou <b>0</b>. Esta peça existe no catálogo, mas não está no balcão.</p>
      <p><a class="ligacao" href="/catalogo">Ver peças com estoque</a></p>
    </div>`;

  return documento({
    titulo: `${produto.nome} — Sirius Pratas`,
    descricao: produto.descricao,
    corpo: `${topo(produto.categoria_slug, loja)}
<main class="pagina">
  <nav class="migalha" aria-label="Trilha"><a href="/catalogo">Catálogo</a> <span>/</span> <a href="/catalogo?categoria=${produto.categoria_slug}">${esc(
      produto.categoria_nome
    )}</a> <span>/</span> <b>${esc(produto.nome)}</b></nav>
  <article class="ficha">
    <div class="ficha-visual">${galeria}</div>
    <div class="ficha-texto">
      <p class="olho">${esc(produto.categoria_nome)} · ${esc(produto.codigo || "sem código")}</p>
      <h1 class="titulo-2">${esc(produto.nome)}</h1>
      <p class="ficha-preco">${dinheiro(produto.preco_centavos)} ${seloEstoque(produto.estoque)}</p>
      <p class="corpo">${esc(produto.descricao)}</p>
      ${
        produto.estoque > 0
          ? `<form method="post" action="/carrinho/adicionar" class="ficha-acao">
        <input type="hidden" name="produto_id" value="${produto.id}">
        <input type="hidden" name="voltar" value="/catalogo/${esc(produto.slug)}">
        <label class="quantidade-campo">Qtd <input type="number" name="quantidade" value="1" min="1" max="${produto.estoque}"></label>
        <button class="botao botao-grande" type="submit">Adicionar ao carrinho</button>
      </form>`
          : semEstoque
      }
      <dl class="ficha-dados">
        <div><dt>Estoque</dt><dd>${produto.estoque} ${produto.estoque === 1 ? "unidade" : "unidades"}</dd></div>
        <div><dt>Imagens no banco</dt><dd>${imagens.length}</dd></div>
        <div><dt>Atualizado</dt><dd>${esc(produto.atualizado_em)}</dd></div>
      </dl>
      <p class="ficha-nota">Gravação inclusa em peças marcadas como engravable. Prata 925, garantia de 1 ano.</p>
    </div>
  </article>
  ${
    relacionados.length
      ? `<section class="relacionados"><h2 class="titulo-3">Também em ${esc(produto.categoria_nome)}</h2><ul class="grade-catalogo">${relacionados
          .map(cartao)
          .join("")}</ul></section>`
      : ""
  }
</main>
${rodape()}`,
    extraCabeca: capa ? `<link rel="preload" as="image" href="/imagem/${capa.id}">` : ""
  });
}

/* ---------- área do funcionário ---------- */

export function cabecaAdmin(funcionario, titulo) {
  return `<header class="topo esta-preso admin-topo">
  <div class="topo-linha">
    <a class="marca" href="/admin/painel">
      <img class="marca-logo" src="/assets/sirius-logo.svg" alt="Sirius" width="300" height="62">
      <span class="marca-fio" aria-hidden="true"></span>
      <span class="marca-nome">Sirius<br>Pratas</span>
    </a>
    <nav class="nav" aria-label="Administração">
      <a href="/admin/painel"${titulo === "painel" ? ' aria-current="page"' : ""}>Painel</a>
      ${funcionario.papel === "chefe" ? `<a href="/admin/equipe"${titulo === "equipe" ? ' aria-current="page"' : ""}>Equipe</a>` : ""}
      ${funcionario.papel === "chefe" ? `<a href="/admin/config"${titulo === "config" ? ' aria-current="page"' : ""}>Configurações</a>` : ""}
      <a href="/catalogo" target="_blank" rel="noopener">Ver catálogo</a>
    </nav>
    <form method="post" action="/admin/sair" class="admin-sair">
      <span class="admin-quem">${esc(funcionario.nome)} · ${esc(funcionario.papel)}</span>
      <button class="botao botao-topo" type="submit">Sair</button>
    </form>
  </div>
</header>`;
}

export function paginaLogin({ erro = "", aviso = "", email = "" }) {
  return documento({
    titulo: "Área do funcionário — Sirius Pratas",
    corpo: `<main class="entrar">
  <div class="entrar-caixa">
    <a class="marca entrar-marca" href="/">
      <img class="marca-logo" src="/assets/sirius-logo.svg" alt="Sirius" width="300" height="62">
      <span class="marca-fio" aria-hidden="true"></span>
      <span class="marca-nome">Sirius<br>Pratas</span>
    </a>
    <h1 class="titulo-3">Área do funcionário</h1>
    <p class="corpo entrar-sub">Catálogo, estoque e imagens. Acesso restrito à equipe do balcão.</p>
    ${erro ? `<p class="recado recado-erro" role="alert">${esc(erro)}</p>` : ""}
    ${aviso ? `<p class="recado recado-ok" role="status">${esc(aviso)}</p>` : ""}
    <form method="post" action="/admin/entrar" class="formulario">
      <label>E-mail <input type="email" name="email" value="${esc(email)}" required autocomplete="username"></label>
      <label>Senha <input type="password" name="senha" required autocomplete="current-password"></label>
      <button class="botao botao-grande" type="submit">Entrar</button>
    </form>
    <p class="entrar-pe">Primeiro acesso? Informe o e-mail e uma senha nova — ela é gravada com hash scrypt no banco. <a class="ligacao" href="/catalogo">Voltar ao catálogo</a></p>
  </div>
</main>`,
    extraCabeca: ""
  });
}

export function paginaPainel({ funcionario, produtos, resumo, categorias, pedidos = [], aviso = "", erro = "" }) {
  const linhas = produtos
    .map(
      (p) => `<tr class="${p.estoque > 0 ? "" : "linha-sem"}">
      <td class="celula-nome">
        <span class="celula-foto">${
          p.imagem_id ? `<img src="/imagem/${p.imagem_id}" alt="" width="44" height="44" loading="lazy">` : `<span class="celula-sem-foto">—</span>`
        }</span>
        <span class="celula-texto"><a href="/admin/produto/${p.id}">${esc(p.nome)}</a><span class="celula-cod">${esc(p.codigo || "")} · ${p.imagens} foto${p.imagens === 1 ? "" : "s"}</span></span>
      </td>
      <td>${esc(p.categoria_nome)}</td>
      <td class="celula-num">${dinheiro(p.preco_centavos)}</td>
      <td class="celula-num">${p.estoque}</td>
      <td>
        <form method="post" action="/admin/estoque/${p.id}" class="estoque-form">
          <input type="hidden" name="csrf" value="${esc(funcionario.csrf)}">
          <input type="number" name="quantidade" value="${p.estoque}" min="0" max="9999" aria-label="Estoque de ${esc(p.nome)}">
          <button class="botao botao-mini" type="submit">Salvar</button>
        </form>
      </td>
      <td class="celula-acoes">
        <form method="post" action="/admin/produto/${p.id}/imagem" enctype="multipart/form-data" class="foto-form">
          <input type="hidden" name="csrf" value="${esc(funcionario.csrf)}">
          <label class="foto-escolher" title="Enviar foto de ${esc(p.nome)}">
            <input type="file" name="arquivo" accept="image/jpeg,image/png,image/webp" required aria-label="Foto de ${esc(p.nome)}">
            <span>Foto</span>
          </label>
          <button class="botao botao-mini" type="submit">Enviar</button>
        </form>
        <a class="ligacao" href="/admin/produto/${p.id}">Editar</a>
      </td>
    </tr>`
    )
    .join("");

  return documento({
    titulo: "Painel do catálogo — Sirius Pratas",
    corpo: `${cabecaAdmin(funcionario, "painel")}
<main class="pagina admin">
  <section class="pagina-cabeca">
    <p class="olho">Painel · catálogo e estoque</p>
    <h1 class="titulo-2">O que está no balcão</h1>
    <p class="corpo pagina-sub">${resumo.produtos} peças · ${resumo.com_estoque} com estoque · ${resumo.sem_estoque} sem estoque · ${resumo.unidades} unidades · ${resumo.imagens} imagens no banco.</p>
    ${aviso ? `<p class="recado recado-ok" role="status">${esc(aviso)}</p>` : ""}
    ${erro ? `<p class="recado recado-erro" role="alert">${esc(erro)}</p>` : ""}
  </section>

  <section class="admin-novo">
    <h2 class="titulo-3">Nova peça</h2>
    <form method="post" action="/admin/produto/novo" enctype="multipart/form-data" class="formulario formulario-linha">
      <input type="hidden" name="csrf" value="${esc(funcionario.csrf)}">
      <label>Nome <input type="text" name="nome" required maxlength="120"></label>
      <label>Categoria
        <select name="categoria_id">${categorias
          .map((c) => `<option value="${c.id}">${esc(c.nome)}</option>`)
          .join("")}</select>
      </label>
      <label>Preço (US$) <input type="number" name="preco" step="0.01" min="0" required></label>
      <label>Estoque <input type="number" name="estoque" min="0" value="0"></label>
      <label>Foto (JPG, PNG ou WebP) <input type="file" name="arquivo" accept="image/jpeg,image/png,image/webp"></label>
      <button class="botao" type="submit">Cadastrar</button>
    </form>
    <p class="admin-nota">A foto é opcional aqui e pode ser trocada depois em qualquer linha da tabela.</p>
  </section>

  <section class="admin-tabela">
    <table>
      <caption class="visually-hidden">Produtos do catálogo</caption>
      <thead><tr><th>Peça</th><th>Categoria</th><th>Preço</th><th>Estoque</th><th>Ajustar</th><th></th></tr></thead>
      <tbody>${linhas}</tbody>
    </table>
  </section>

  <section class="admin-tabela admin-pedidos">
    <h2 class="titulo-3">Pedidos recentes</h2>
    <table>
      <thead><tr><th>Pedido</th><th>Cliente</th><th>Total</th><th>Status</th><th></th></tr></thead>
      <tbody>${
        pedidos.length
          ? pedidos
              .map(
                (p) => `<tr>
        <td><a class="ligacao" href="/pedido/${esc(p.numero)}" target="_blank" rel="noopener">${esc(p.numero)}</a><span class="celula-cod">${esc(p.criado_em)}</span></td>
        <td>${esc(p.nome)}<span class="celula-cod">${esc(p.email)}</span></td>
        <td class="celula-num">${dinheiro(p.total_centavos)}</td>
        <td><span class="status status-${esc(p.status)}">${esc(p.status.replace(/_/g, " "))}</span></td>
        <td>${
          p.status === "pago"
            ? `<form method="post" action="/admin/pedido/${p.id}/enviado">
          <input type="hidden" name="csrf" value="${esc(funcionario.csrf)}">
          <button class="botao botao-mini" type="submit">Marcar enviado</button>
        </form>`
            : ""
        }</td>
      </tr>`
              )
              .join("")
          : `<tr><td colspan="5">Nenhum pedido ainda.</td></tr>`
      }</tbody>
    </table>
  </section>
</main>`,
    extraCabeca: ""
  });
}

export function paginaProdutoAdmin({ funcionario, produto, categorias, imagens, movimentos, aviso = "", erro = "" }) {
  return documento({
    titulo: `Editar ${produto.nome} — Sirius Pratas`,
    corpo: `${cabecaAdmin(funcionario, "produto")}
<main class="pagina admin">
  <nav class="migalha"><a href="/admin/painel">Painel</a> <span>/</span> <b>${esc(produto.nome)}</b></nav>
  ${aviso ? `<p class="recado recado-ok" role="status">${esc(aviso)}</p>` : ""}
  ${erro ? `<p class="recado recado-erro" role="alert">${esc(erro)}</p>` : ""}

  <div class="admin-grade">
    <section>
      <h1 class="titulo-3">Dados da peça</h1>
      <form method="post" action="/admin/produto/${produto.id}" class="formulario">
        <input type="hidden" name="csrf" value="${esc(funcionario.csrf)}">
        <label>Nome <input type="text" name="nome" value="${esc(produto.nome)}" required maxlength="120"></label>
        <label>Slug (URL) <input type="text" name="slug" value="${esc(produto.slug)}" required pattern="[a-z0-9-]+"></label>
        <label>Código <input type="text" name="codigo" value="${esc(produto.codigo || "")}" maxlength="40"></label>
        <label>Categoria
          <select name="categoria_id">${categorias
            .map(
              (c) =>
                `<option value="${c.id}"${c.id === produto.categoria_id ? " selected" : ""}>${esc(c.nome)}</option>`
            )
            .join("")}</select>
        </label>
        <label>Preço (US$) <input type="number" name="preco" step="0.01" min="0" value="${(
          produto.preco_centavos / 100
        ).toFixed(2)}" required></label>
        <label>Descrição <textarea name="descricao" rows="4">${esc(produto.descricao)}</textarea></label>
        <label class="caixa"><input type="checkbox" name="ativo" value="1"${produto.ativo ? " checked" : ""}> Visível no catálogo</label>
        <button class="botao botao-grande" type="submit">Salvar dados</button>
      </form>

      <h2 class="titulo-3 admin-secao">Estoque</h2>
      <form method="post" action="/admin/estoque/${produto.id}" class="formulario formulario-linha">
        <input type="hidden" name="csrf" value="${esc(funcionario.csrf)}">
        <label>Quantidade <input type="number" name="quantidade" min="0" max="9999" value="${produto.estoque}" required></label>
        <label>Motivo <input type="text" name="motivo" value="contagem de balcão" maxlength="80"></label>
        <button class="botao" type="submit">Atualizar estoque</button>
      </form>
      <table class="admin-tabela-simples">
        <thead><tr><th>Quando</th><th>Δ</th><th>Ficou</th><th>Motivo</th><th>Quem</th></tr></thead>
        <tbody>${
          movimentos.length
            ? movimentos
                .map(
                  (m) =>
                    `<tr><td>${esc(m.criado_em)}</td><td>${m.delta > 0 ? "+" : ""}${m.delta}</td><td>${m.quantidade_apos}</td><td>${esc(
                      m.motivo
                    )}</td><td>${esc(m.funcionario || "—")}</td></tr>`
                )
                .join("")
            : `<tr><td colspan="5">Nenhum movimento ainda.</td></tr>`
        }</tbody>
      </table>
    </section>

    <section>
      <h2 class="titulo-3">Imagens no banco</h2>
      <p class="corpo admin-nota">Os arquivos ficam como BLOB na tabela <code>imagens</code> e são servidos por <code>/imagem/&lt;id&gt;</code>.</p>
      <ul class="admin-imagens">${
        imagens.length
          ? imagens
              .map(
                (i) => `<li>
          <img src="/imagem/${i.id}" alt="${esc(i.alt || produto.nome)}" width="160" height="160">
          <span>${esc(i.nome)}</span>
          <form method="post" action="/admin/imagem/${i.id}/remover">
            <input type="hidden" name="csrf" value="${esc(funcionario.csrf)}">
            <button class="botao botao-mini" type="submit">Remover</button>
          </form>
        </li>`
              )
              .join("")
          : `<li class="admin-sem-imagem">Nenhuma imagem cadastrada.</li>`
      }</ul>
      <form method="post" action="/admin/produto/${produto.id}/imagem" enctype="multipart/form-data" class="formulario">
        <input type="hidden" name="csrf" value="${esc(funcionario.csrf)}">
        <label>Arquivo (JPG, PNG ou WebP, até 4 MB) <input type="file" name="arquivo" accept="image/jpeg,image/png,image/webp" required></label>
        <label>Texto alternativo <input type="text" name="alt" maxlength="140" placeholder="Descrição da foto"></label>
        <button class="botao" type="submit">Enviar imagem</button>
      </form>
      <p class="admin-nota"><a class="ligacao" href="/catalogo/${esc(produto.slug)}" target="_blank" rel="noopener">Ver esta peça no catálogo</a></p>
    </section>
  </div>
</main>`,
    extraCabeca: ""
  });
}

export function paginaConfig({ funcionario, google, pagamento, aviso = "", erro = "" }) {
  return documento({
    titulo: "Configurações — Sirius Pratas",
    corpo: `${cabecaAdmin(funcionario, "config")}
<main class="pagina admin">
  <section class="pagina-cabeca">
    <p class="olho">Configurações · acesso de chefe</p>
    <h1 class="titulo-2">Chaves e strings</h1>
    <p class="corpo pagina-sub">Cole as chaves aqui. Elas ficam na tabela <code>configuracoes</code> do banco e valem na hora, sem reiniciar o servidor.</p>
    ${aviso ? `<p class="recado recado-ok" role="status">${esc(aviso)}</p>` : ""}
    ${erro ? `<p class="recado recado-erro" role="alert">${esc(erro)}</p>` : ""}
  </section>

  <div class="admin-grade">
    <section>
      <h2 class="titulo-3">Login com Google (OAuth2)</h2>
      <p class="corpo admin-nota">Situação: <b>${google.configurado ? "configurado" : "não configurado"}</b> · origem das chaves: <b>${esc(
        google.origem
      )}</b></p>
      <form method="post" action="/admin/config/google" class="formulario">
        <input type="hidden" name="csrf" value="${esc(funcionario.csrf)}">
        <label>Client ID <input type="text" name="client_id" value="${esc(google.clientId)}" maxlength="200" autocomplete="off" spellcheck="false"></label>
        <label>Client Secret <input type="password" name="client_secret" value="" placeholder="${
          google.clientSecret ? "••••••••  (salvo — deixe em branco para manter)" : "cole o secret"
        }" maxlength="200" autocomplete="new-password"></label>
        <label>URL pública (opcional) <input type="url" name="public_url" value="${esc(google.publicUrl)}" placeholder="https://loja.exemplo.com" maxlength="200"></label>
        <button class="botao botao-grande" type="submit">Salvar chaves do Google</button>
      </form>
      <p class="admin-nota">Cadastre este endereço como <b>Authorized redirect URI</b> no console do Google:</p>
      <p class="config-uri"><code>${esc(google.redirectUri)}</code></p>
      <form method="post" action="/admin/config/google/limpar" class="config-limpar">
        <input type="hidden" name="csrf" value="${esc(funcionario.csrf)}">
        <button class="botao botao-mini" type="submit">Apagar chaves do banco</button>
      </form>
    </section>

    <section>
      <h2 class="titulo-3">Pagamento</h2>
      <p class="corpo admin-nota">Provedor em uso: <b>${esc(pagamento.rotulo)}</b> (${esc(pagamento.id)}) · métodos: ${esc(
        pagamento.metodos.join(", ")
      )}.</p>
      <p class="corpo admin-nota">${esc(pagamento.aviso)}</p>
      <table class="admin-tabela-simples">
        <thead><tr><th>Provedor</th><th>PIX</th><th>Cartão</th><th>Chave</th></tr></thead>
        <tbody>${pagamento.provedores
          .map(
            (p) => `<tr>
          <td>${esc(p.rotulo)}</td>
          <td>${p.metodos.includes("pix") ? "sim" : "—"}</td>
          <td>${p.metodos.includes("cartao") ? "sim" : "—"}</td>
          <td>${p.configurado ? "configurado" : "falta"}</td>
        </tr>`
          )
          .join("")}</tbody>
      </table>
      <p class="admin-nota">Para trocar de provedor, defina <code>PROVEDOR_PAGAMENTO</code> no ambiente e reinicie.</p>
    </section>
  </div>
  <p class="admin-nota"><a class="ligacao" href="/admin/painel">Voltar ao painel</a></p>
</main>`,
    extraCabeca: ""
  });
}

export function paginaErro({ codigo, mensagem }) {
  return documento({
    titulo: `${codigo} — Sirius Pratas`,
    corpo: `<main class="entrar"><div class="entrar-caixa">
      <p class="olho">Erro ${codigo}</p>
      <h1 class="titulo-3">${esc(mensagem)}</h1>
      <p class="corpo"><a class="ligacao" href="/catalogo">Voltar ao catálogo</a></p>
    </div></main>`
  });
}
