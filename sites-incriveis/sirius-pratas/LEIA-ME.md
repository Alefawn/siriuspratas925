# Sirius Pratas — site, catálogo e banco

Página de vendas com rolagem-cena, catálogo gerado a partir de um banco SQLite e
área do funcionário para manter peças, estoque e imagens. Marca própria SIRIUS:
o wordmark fica em `assets/sirius-logo.svg`.

## Rodar

```bash
node servidor.mjs          # http://localhost:4600
PORTA=8080 node servidor.mjs
```

Não há build nem dependência de runtime: o banco usa o `node:sqlite` nativo
(Node 22+). O `playwright-core` em `node_modules` serve só aos scripts de
verificação.

## Rotas

| Rota | O que é |
|---|---|
| `/` | página de vendas; a lista de preços é montada no servidor a partir do banco |
| `/catalogo` | grade de peças com filtro por categoria e busca |
| `/catalogo?categoria=<slug>` | categoria; sem peça com estoque mostra o estado "Sem estoque" |
| `/catalogo/<slug>` | ficha da peça, galeria, estoque e aviso quando zerado |
| `/imagem/<id>` | imagem servida do BLOB da tabela `imagens` |
| `/admin` | entrada do funcionário |
| `/admin/painel` | lista de peças, cadastro novo e ajuste rápido de estoque |
| `/admin/produto/<id>` | dados, estoque com histórico e upload de imagem |
| `/admin/equipe` | só chefe: cadastra funcionário, muda papel e ativa/desativa |
| `/admin/config` | só chefe: cola as chaves do Google e vê o estado do pagamento |
| `/entrar` · `/entrar?modo=cadastrar` | conta de cliente por e-mail e senha, ou Google |
| `/entrar/google` · `/entrar/google/retorno` | OAuth2 do Google (authorization code) |
| `/conta` | dados do cliente e histórico de pedidos |
| `/carrinho` | carrinho com quantidade, remoção e resumo com frete |
| `/checkout` | entrega e criação do pedido |
| `/pedido/<numero>` | itens, pagamentos e as duas formas de pagar |
| `/pagamento/<referencia>/qr.svg` | QR do PIX gerado a partir do BR Code |
| `/webhooks/pagamento/<provedor>` | confirmação de pagamento vinda do provedor |

## Banco (`dados/catalogo.db`)

| Tabela | Guarda |
|---|---|
| `funcionarios` | nome, e-mail, papel (`admin`/`funcionario`), senha com hash scrypt + salt |
| `sessoes` | token de sessão com validade de 12 h |
| `categorias` | charms, braceletes, anéis, colares, brincos, gravação, presentes || `produtos` | nome, slug, código, categoria, preço em centavos, descrição, ativo |
| `estoque` | quantidade por peça, quem ajustou e quando |
| `imagens` | arquivo como BLOB, mime, texto alternativo e ordem |
| `movimentos_estoque` | histórico de cada ajuste (delta, saldo, motivo, funcionário) |
| `clientes` | conta de cliente: nome, e-mail, senha scrypt ou `google_id` |
| `sessoes_cliente` | sessão de cliente, 30 dias |
| `carrinhos` · `carrinho_itens` | carrinho anônimo (token) ou da conta, com preço congelado |
| `pedidos` · `pedido_itens` | pedido com status, entrega e itens copiados do carrinho |
| `pagamentos` | tentativa de PIX ou cartão, provedor, status e referência |
| `oauth_estados` | `state` de cada ida ao Google, consumido uma vez |
| `configuracoes` | chaves e strings editadas pelo painel (Google, URL pública) |

```bash
node banco.mjs            # cria o esquema e semeia se estiver vazio
node banco.mjs --zerar    # apaga o arquivo e semeia de novo
```

A semeadura traz as 40 peças de `dados/produtos-iniciais.json` (26 charms e 14
braceletes, preços de $40 a $812), 14 fotos reais de `assets/fotos` e 26
placeholders SVG gravados no próprio banco.

## Papéis

| Papel | Pode |
|---|---|
| `chefe` | tudo do admin e mais `/admin/equipe` (cadastrar, mudar papel, desativar) |
| `admin` | painel, catálogo, estoque, imagens e pedidos |
| `funcionario` | painel, catálogo, estoque e imagens |

Ninguém muda o próprio papel nem desativa a própria conta.

## Pagamentos

O provedor vem de `PROVEDOR_PAGAMENTO` (`simulado` por padrão):

| Provedor | PIX | Cartão | Precisa de |
|---|---|---|---|
| `simulado` | BR Code EMV real, CRC16 conferido | aprova, e recusa o final `0002` | nada |
| `stripe` | não | PaymentIntent | `STRIPE_SECRET_KEY` |
| `mercadopago` | cobrança PIX | pagamento com token | `MERCADOPAGO_ACCESS_TOKEN` |

O PIX do sandbox é um BR Code válido: dá para conferir o CRC16 e ler o QR. A
confirmação acontece pelo botão "Simular pagamento recebido" ou por
`POST /webhooks/pagamento/<provedor>` com `{"referencia":"...","status":"aprovado"}`.
Ao aprovar, o pedido vira `pago` e o estoque é baixado.

Nenhum dado de cartão é gravado: só bandeira e os 4 últimos dígitos. O número
passa por Luhn, validade e CVV antes de qualquer cobrança.

## Login com Google

Entre como chefe em `/admin/config`, cole **Client ID** e **Client Secret** e
salve. As chaves vão para a tabela `configuracoes` e valem na hora, sem reiniciar.
A página mostra o `redirect_uri` exato para cadastrar no console do Google:

```
http://localhost:4600/entrar/google/retorno
```

Em produção, preencha também **URL pública** (`https://loja.exemplo.com`) para o
`redirect_uri` sair certo. O banco vence o ambiente; se preferir variáveis:

```bash
GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... PUBLIC_URL=https://loja.exemplo.com node servidor.mjs
```

Sem chave nenhuma a página mostra "indisponível" em vez de um botão quebrado.
Também dá para usar um `.env` na raiz do projeto (`CHAVE=valor` por linha).

## Primeiro acesso do funcionário

Três funcionários já vêm com senha, gravada com hash scrypt:

| E-mail | Papel | Senha |
|---|---|---|
| `chefe@siriuspratas.com` | chefe | `sirius2026` |
| `balcao@siriuspratas.com` | admin | `sirius2026` |
| `estoque@siriuspratas.com` | funcionario | `sirius2026` |

Troque antes de publicar:

```bash
node banco.mjs --senha=chefe@siriuspratas.com=outraSenha
```

A senha inicial também pode vir de `SENHA_INICIAL` no ambiente na hora de semear.
Funcionário cadastrado em `/admin/equipe` continua definindo a própria senha no
primeiro acesso (8 caracteres ou mais).

## Verificação

```bash
node verificar-local.mjs --url http://localhost:4600 --saida verificacao
node conferir-catalogo.mjs
node conferir-lista.mjs
node conferir-loja.mjs
node conferir-admin.mjs
```

`conferir-loja.mjs` percorre cadastro, carrinho, checkout, PIX, conta e a tela de
equipe nos dois tamanhos, e falha se houver erro de console.

O primeiro gera os screenshots de rolagem (desktop, celular e movimento
reduzido); o segundo abre catálogo, ficha, login, painel e edição nos dois
tamanhos e falha se houver erro de console.
