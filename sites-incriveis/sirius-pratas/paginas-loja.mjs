/* Sirius Pratas — páginas da loja: entrar, conta, carrinho, checkout, pedido e equipe. */

import { esc, dinheiro, topo, rodape, documento } from "./paginas.mjs";

function recados({ aviso = "", erro = "" }) {
  return `${erro ? `<p class="recado recado-erro" role="alert">${esc(erro)}</p>` : ""}${
    aviso ? `<p class="recado recado-ok" role="status">${esc(aviso)}</p>` : ""
  }`;
}

function botaoGoogle({ proximo = "/conta", configurado = true }) {
  if (!configurado) {
    return `<div class="google-indisponivel">
      <span class="google-marca" aria-hidden="true">G</span>
      <span>Entrar com Google — indisponível: defina <code>GOOGLE_CLIENT_ID</code> e <code>GOOGLE_CLIENT_SECRET</code> no servidor.</span>
    </div>`;
  }
  return `<a class="botao-google" href="/entrar/google?proximo=${encodeURIComponent(proximo)}">
      <span class="google-marca" aria-hidden="true">G</span>
      <span>Continuar com Google</span>
    </a>`;
}

/* ---------- entrar / cadastrar ---------- */

export function paginaEntrarCliente({ modo = "entrar", erro = "", aviso = "", email = "", nome = "", google = false, loja = {} }) {
  const cadastro = modo === "cadastrar";
  return documento({
    titulo: `${cadastro ? "Criar conta" : "Entrar"} — Sirius Pratas`,
    descricao: "Conta de cliente Sirius Pratas: carrinho, pedidos e pagamento.",
    corpo: `${topo("", loja)}
<main class="entrar">
  <div class="entrar-caixa">
    <p class="olho">${cadastro ? "Nova conta" : "Sua conta"}</p>
    <h1 class="titulo-3">${cadastro ? "Criar conta de cliente" : "Entrar na sua conta"}</h1>
    <p class="corpo entrar-sub">O carrinho fica salvo na conta e o histórico de pedidos acompanha você.</p>
    ${recados({ aviso, erro })}
    ${botaoGoogle({ proximo: "/conta", configurado: google })}
    <p class="entrar-ou"><span>ou com e-mail</span></p>
    <form method="post" action="${cadastro ? "/entrar/cadastrar" : "/entrar"}" class="formulario">
      ${cadastro ? `<label>Nome <input type="text" name="nome" value="${esc(nome)}" required maxlength="80" autocomplete="name"></label>` : ""}
      <label>E-mail <input type="email" name="email" value="${esc(email)}" required autocomplete="email"></label>
      <label>Senha <input type="password" name="senha" required minlength="8" autocomplete="${cadastro ? "new-password" : "current-password"}"></label>
      <button class="botao botao-grande" type="submit">${cadastro ? "Criar conta" : "Entrar"}</button>
    </form>
    <p class="entrar-pe">${
      cadastro
        ? `Já tem conta? <a class="ligacao" href="/entrar">Entrar</a>`
        : `Primeira compra? <a class="ligacao" href="/entrar?modo=cadastrar">Criar conta</a>`
    } · <a class="ligacao" href="/catalogo">Voltar ao catálogo</a></p>
  </div>
</main>
${rodape()}`,
    extraCabeca: ""
  });
}

/* ---------- conta ---------- */

export function paginaConta({ cliente, pedidos, loja = {}, aviso = "", erro = "" }) {
  const linhas = pedidos.length
    ? pedidos
        .map(
          (p) => `<tr>
        <td><a class="ligacao" href="/pedido/${esc(p.numero)}">${esc(p.numero)}</a></td>
        <td>${esc(p.criado_em)}</td>
        <td class="celula-num">${dinheiro(p.total_centavos)}</td>
        <td><span class="status status-${esc(p.status)}">${esc(p.status.replace(/_/g, " "))}</span></td>
      </tr>`
        )
        .join("")
    : `<tr><td colspan="4">Nenhum pedido ainda. <a class="ligacao" href="/catalogo">Ver o catálogo</a></td></tr>`;

  return documento({
    titulo: "Minha conta — Sirius Pratas",
    corpo: `${topo("", loja)}
<main class="pagina">
  <section class="pagina-cabeca">
    <p class="olho">Minha conta</p>
    <h1 class="titulo-2">${esc(cliente.nome)}</h1>
    <p class="corpo pagina-sub">${esc(cliente.email)}${cliente.google_id ? " · conectada ao Google" : ""}</p>
    ${recados({ aviso, erro })}
  </section>
  <section class="conta-grade">
    <div>
      <h2 class="titulo-3">Pedidos</h2>
      <table class="admin-tabela-simples conta-tabela">
        <thead><tr><th>Pedido</th><th>Data</th><th>Total</th><th>Status</th></tr></thead>
        <tbody>${linhas}</tbody>
      </table>
    </div>
    <aside class="conta-lado">
      <h2 class="titulo-3">Sessão</h2>
      <p class="corpo admin-nota">Sessão de cliente com cookie HttpOnly, válida por 30 dias.</p>
      <form method="post" action="/sair"><button class="botao" type="submit">Sair da conta</button></form>
      <p class="admin-nota"><a class="ligacao" href="/carrinho">Ir ao carrinho</a></p>
    </aside>
  </section>
</main>
${rodape()}`,
    extraCabeca: ""
  });
}

/* ---------- carrinho ---------- */

export function paginaCarrinho({ resumo, loja = {}, aviso = "", erro = "" }) {
  const linhas = resumo.itens
    .map(
      (i) => `<tr>
      <td class="carrinho-produto">
        ${i.imagem_id ? `<img src="/imagem/${i.imagem_id}" alt="" width="72" height="72" loading="lazy">` : ""}
        <span><a class="ligacao" href="/catalogo/${esc(i.slug)}">${esc(i.nome)}</a><small>${dinheiro(i.preco_centavos)} cada · ${i.estoque} em estoque</small></span>
      </td>
      <td>
        <form method="post" action="/carrinho/quantidade" class="estoque-form">
          <input type="hidden" name="produto_id" value="${i.produto_id}">
          <input type="number" name="quantidade" value="${i.quantidade}" min="0" max="${i.estoque}" aria-label="Quantidade de ${esc(i.nome)}">
          <button class="botao botao-mini" type="submit">Atualizar</button>
        </form>
      </td>
      <td class="celula-num">${dinheiro(i.preco_centavos * i.quantidade)}</td>
      <td>
        <form method="post" action="/carrinho/remover">
          <input type="hidden" name="produto_id" value="${i.produto_id}">
          <button class="botao botao-mini" type="submit">Remover</button>
        </form>
      </td>
    </tr>`
    )
    .join("");

  const vazio = `<div class="vazio" role="status">
      <p class="vazio-selo">Carrinho vazio</p>
      <h2 class="vazio-titulo">Nenhuma peça no carrinho.</h2>
      <p class="vazio-texto">Escolha uma peça no catálogo; o carrinho guarda a seleção por 30 dias.</p>
      <p class="vazio-acoes"><a class="botao" href="/catalogo">Ver o catálogo</a></p>
    </div>`;

  return documento({
    titulo: "Carrinho — Sirius Pratas",
    corpo: `${topo("", loja)}
<main class="pagina">
  <section class="pagina-cabeca">
    <p class="olho">Carrinho</p>
    <h1 class="titulo-2">${resumo.unidades} ${resumo.unidades === 1 ? "peça" : "peças"}</h1>
    ${recados({ aviso, erro })}
  </section>
  ${
    resumo.itens.length
      ? `<div class="carrinho-grade">
    <table class="carrinho-tabela">
      <thead><tr><th>Peça</th><th>Quantidade</th><th>Subtotal</th><th></th></tr></thead>
      <tbody>${linhas}</tbody>
    </table>
    <aside class="carrinho-resumo">
      <h2 class="titulo-3">Resumo</h2>
      <dl>
        <div><dt>Subtotal</dt><dd>${dinheiro(resumo.subtotal)}</dd></div>
        <div><dt>Frete</dt><dd>${resumo.frete ? dinheiro(resumo.frete) : "grátis"}</dd></div>
        <div class="resumo-total"><dt>Total</dt><dd>${dinheiro(resumo.total)}</dd></div>
      </dl>
      <p class="admin-nota">Frete grátis acima de $150.00.</p>
      <a class="botao botao-grande" href="/checkout">Ir para o pagamento</a>
      <p class="admin-nota"><a class="ligacao" href="/catalogo">Continuar comprando</a></p>
    </aside>
  </div>`
      : vazio
  }
</main>
${rodape()}`,
    extraCabeca: ""
  });
}

/* ---------- checkout ---------- */

export function paginaCheckout({ resumo, cliente, loja = {}, aviso = "", erro = "" }) {
  return documento({
    titulo: "Pagamento — Sirius Pratas",
    corpo: `${topo("", loja)}
<main class="pagina">
  <section class="pagina-cabeca">
    <p class="olho">Checkout</p>
    <h1 class="titulo-2">Entrega e pagamento</h1>
    ${recados({ aviso, erro })}
  </section>
  <div class="carrinho-grade">
    <form method="post" action="/checkout" class="formulario checkout-form">
      <label>Nome completo <input type="text" name="nome" value="${esc(cliente.nome)}" required maxlength="80" autocomplete="name"></label>
      <label>E-mail <input type="email" name="email" value="${esc(cliente.email)}" required autocomplete="email"></label>
      <label>Telefone <input type="tel" name="telefone" value="${esc(cliente.telefone || "")}" maxlength="24" autocomplete="tel"></label>
      <label>CEP <input type="text" name="cep" maxlength="12" autocomplete="postal-code"></label>
      <label>Endereço <input type="text" name="endereco" maxlength="160" autocomplete="street-address"></label>
      <button class="botao botao-grande" type="submit">Criar pedido e pagar</button>
      <p class="admin-nota">O estoque é conferido de novo ao criar o pedido.</p>
    </form>
    <aside class="carrinho-resumo">
      <h2 class="titulo-3">Seu pedido</h2>
      <ul class="checkout-itens">${resumo.itens
        .map((i) => `<li><span>${i.quantidade}× ${esc(i.nome)}</span><b>${dinheiro(i.preco_centavos * i.quantidade)}</b></li>`)
        .join("")}</ul>
      <dl>
        <div><dt>Subtotal</dt><dd>${dinheiro(resumo.subtotal)}</dd></div>
        <div><dt>Frete</dt><dd>${resumo.frete ? dinheiro(resumo.frete) : "grátis"}</dd></div>
        <div class="resumo-total"><dt>Total</dt><dd>${dinheiro(resumo.total)}</dd></div>
      </dl>
    </aside>
  </div>
</main>
${rodape()}`,
    extraCabeca: ""
  });
}

/* ---------- pedido ---------- */

export function paginaPedido({ pedido, itens, pagamentos, pix, provedor, loja = {}, aviso = "", erro = "" }) {
  const pago = pedido.status === "pago";
  const linhas = itens
    .map(
      (i) => `<tr><td>${i.quantidade}× ${esc(i.nome)}</td><td class="celula-num">${dinheiro(i.preco_centavos * i.quantidade)}</td></tr>`
    )
    .join("");

  const historico = pagamentos.length
    ? `<div class="tabela-rolavel"><table class="admin-tabela-simples">
      <thead><tr><th>Quando</th><th>Método</th><th>Provedor</th><th>Valor</th><th>Status</th><th>Referência</th></tr></thead>
      <tbody>${pagamentos
        .map(
          (p) => `<tr>
        <td>${esc(p.criado_em)}</td>
        <td>${esc(p.metodo)}${p.cartao_final ? ` · ${esc(p.cartao_bandeira || "")} ****${esc(p.cartao_final)}` : ""}</td>
        <td>${esc(p.provedor)}</td>
        <td class="celula-num">${dinheiro(p.valor_centavos)}</td>
        <td><span class="status status-${esc(p.status)}">${esc(p.status)}</span></td>
        <td><code>${esc(p.referencia)}</code></td>
      </tr>`
        )
        .join("")}</tbody>
    </table></div>`
    : `<p class="admin-nota">Nenhuma tentativa de pagamento ainda.</p>`;

  const areaPix = pix
    ? `<div class="pix-caixa">
      <img class="pix-qr" src="/pagamento/${esc(pix.referencia)}/qr.svg" alt="QR Code do PIX do pedido ${esc(pedido.numero)}" width="260" height="260">
      <div class="pix-dados">
        <p class="olho">PIX copia e cola</p>
        <textarea class="pix-codigo" readonly rows="4" aria-label="Código PIX copia e cola">${esc(pix.detalhe)}</textarea>
        <p class="admin-nota">BR Code EMV com CRC16 conferido · valor ${dinheiro(pedido.total_centavos)} · referência <code>${esc(pix.referencia)}</code></p>
        ${
          provedor.id === "simulado"
            ? `<form method="post" action="/pedido/${esc(pedido.numero)}/pix/confirmar">
          <button class="botao" type="submit">Simular pagamento recebido</button>
        </form>`
            : `<p class="admin-nota">A confirmação chega pelo webhook do provedor.</p>`
        }
      </div>
    </div>`
    : `<form method="post" action="/pedido/${esc(pedido.numero)}/pix" class="formulario formulario-linha">
      <button class="botao" type="submit">Gerar PIX de ${dinheiro(pedido.total_centavos)}</button>
    </form>`;

  const areaCartao = `<form method="post" action="/pedido/${esc(pedido.numero)}/cartao" class="formulario cartao-form">
      <label>Número do cartão <input type="text" name="numero" inputmode="numeric" autocomplete="cc-number" placeholder="4242 4242 4242 4242" required maxlength="23"></label>
      <label>Nome impresso <input type="text" name="nome" autocomplete="cc-name" required maxlength="60"></label>
      <div class="cartao-linha">
        <label>Validade <input type="text" name="validade" placeholder="MM/AA" autocomplete="cc-exp" required maxlength="7"></label>
        <label>CVV <input type="password" name="cvv" inputmode="numeric" autocomplete="cc-csc" required maxlength="4"></label>
      </div>
      <button class="botao botao-grande" type="submit">Pagar ${dinheiro(pedido.total_centavos)} no cartão</button>
      <p class="admin-nota">Nada de cartão é gravado: só bandeira e os 4 últimos dígitos. Provedor atual: <b>${esc(provedor.rotulo)}</b>.</p>
    </form>`;

  return documento({
    titulo: `Pedido ${pedido.numero} — Sirius Pratas`,
    corpo: `${topo("", loja)}
<main class="pagina">
  <section class="pagina-cabeca">
    <p class="olho">Pedido ${esc(pedido.numero)}</p>
    <h1 class="titulo-2">${pago ? "Pagamento confirmado" : "Aguardando pagamento"}</h1>
    <p class="corpo pagina-sub">${esc(pedido.nome)} · ${esc(pedido.email)} · criado em ${esc(pedido.criado_em)} · <span class="status status-${esc(
      pedido.status
    )}">${esc(pedido.status.replace(/_/g, " "))}</span></p>
    ${recados({ aviso, erro })}
  </section>
  <div class="carrinho-grade">
    <div class="pedido-coluna">
      <h2 class="titulo-3">Itens</h2>
      <table class="admin-tabela-simples">
        <tbody>${linhas}</tbody>
        <tfoot>
          <tr><td>Subtotal</td><td class="celula-num">${dinheiro(pedido.subtotal_centavos)}</td></tr>
          <tr><td>Frete</td><td class="celula-num">${pedido.frete_centavos ? dinheiro(pedido.frete_centavos) : "grátis"}</td></tr>
          <tr class="resumo-total"><td>Total</td><td class="celula-num">${dinheiro(pedido.total_centavos)}</td></tr>
        </tfoot>
      </table>
      <h2 class="titulo-3 admin-secao">Pagamentos</h2>
      ${historico}
    </div>
    <aside class="carrinho-resumo">
      ${
        pago
          ? `<h2 class="titulo-3">Tudo certo</h2>
        <p class="corpo">O estoque já foi baixado e o pedido está registrado. Você recebe a confirmação em ${esc(pedido.email)}.</p>
        <p class="admin-nota"><a class="ligacao" href="/conta">Ver meus pedidos</a></p>`
          : `<h2 class="titulo-3">Pagar com PIX</h2>
        ${areaPix}
        <h2 class="titulo-3 admin-secao">Pagar com cartão</h2>
        ${areaCartao}`
      }
    </aside>
  </div>
</main>
${rodape()}`,
    extraCabeca: ""
  });
}

/* ---------- equipe (só chefe) ---------- */

export function paginaEquipe({ funcionario, equipe, loja = {}, aviso = "", erro = "" }) {
  const linhas = equipe
    .map(
      (f) => `<tr class="${f.ativo ? "" : "linha-sem"}">
      <td class="celula-nome">${esc(f.nome)}<span class="celula-cod">${esc(f.email)}</span></td>
      <td>
        <form method="post" action="/admin/equipe/${f.id}/papel" class="estoque-form">
          <input type="hidden" name="csrf" value="${esc(funcionario.csrf)}">
          <select name="papel" aria-label="Papel de ${esc(f.nome)}">
            ${["chefe", "admin", "funcionario"]
              .map((p) => `<option value="${p}"${f.papel === p ? " selected" : ""}>${p}</option>`)
              .join("")}
          </select>
          <button class="botao botao-mini" type="submit">Salvar</button>
        </form>
      </td>
      <td>${f.tem_senha ? "senha definida" : "primeiro acesso pendente"}</td>
      <td>${f.ativo ? "ativo" : "inativo"}</td>
      <td>
        <form method="post" action="/admin/equipe/${f.id}/ativo">
          <input type="hidden" name="csrf" value="${esc(funcionario.csrf)}">
          <input type="hidden" name="ativo" value="${f.ativo ? "0" : "1"}">
          <button class="botao botao-mini" type="submit"${f.id === funcionario.id ? " disabled" : ""}>${f.ativo ? "Desativar" : "Reativar"}</button>
        </form>
      </td>
    </tr>`
    )
    .join("");

  return documento({
    titulo: "Equipe — Sirius Pratas",
    corpo: `${topo("", loja)}
<main class="pagina admin">
  <section class="pagina-cabeca">
    <p class="olho">Equipe · acesso de chefe</p>
    <h1 class="titulo-2">Quem entra no painel</h1>
    <p class="corpo pagina-sub">Chefe administra papéis; admin e funcionário cuidam de catálogo e estoque.</p>
    ${recados({ aviso, erro })}
  </section>
  <section class="admin-novo">
    <h2 class="titulo-3">Novo funcionário</h2>
    <form method="post" action="/admin/equipe/novo" class="formulario formulario-linha">
      <input type="hidden" name="csrf" value="${esc(funcionario.csrf)}">
      <label>Nome <input type="text" name="nome" required maxlength="80"></label>
      <label>E-mail <input type="email" name="email" required maxlength="120"></label>
      <label>Papel
        <select name="papel">
          <option value="funcionario">funcionario</option>
          <option value="admin">admin</option>
          <option value="chefe">chefe</option>
        </select>
      </label>
      <button class="botao" type="submit">Cadastrar</button>
    </form>
    <p class="admin-nota">A senha é criada no primeiro acesso do funcionário, com hash scrypt.</p>
  </section>
  <section class="admin-tabela">
    <table>
      <thead><tr><th>Pessoa</th><th>Papel</th><th>Senha</th><th>Situação</th><th></th></tr></thead>
      <tbody>${linhas}</tbody>
    </table>
  </section>
  <p class="admin-nota"><a class="ligacao" href="/admin/painel">Voltar ao painel</a></p>
</main>
${rodape()}`,
    extraCabeca: ""
  });
}
