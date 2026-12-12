/* Sirius Pratas — pagamentos.
 *
 * Um provedor por variável de ambiente (PROVEDOR_PAGAMENTO):
 *   simulado    (padrão) gera PIX de verdade (BR Code EMV) e simula o cartão
 *   stripe      usa a API da Stripe quando STRIPE_SECRET_KEY existe
 *   mercadopago usa a API do Mercado Pago quando MERCADOPAGO_ACCESS_TOKEN existe
 *
 * Nenhum dado de cartão é gravado: só bandeira e os 4 últimos dígitos.
 */
import { randomBytes } from "node:crypto";
import QRCode from "qrcode";

export class ErroPagamento extends Error {
  constructor(mensagem, campo = null) {
    super(mensagem);
    this.name = "ErroPagamento";
    this.campo = campo;
  }
}

const PIX_CHAVE = process.env.PIX_CHAVE || "pagamentos@siriuspratas.com";
const PIX_NOME = (process.env.PIX_NOME || "SIRIUS PRATAS").slice(0, 25);
const PIX_CIDADE = (process.env.PIX_CIDADE || "SAO PAULO").slice(0, 15);

export const PROVEDOR_ATUAL = (process.env.PROVEDOR_PAGAMENTO || "simulado").toLowerCase();

const PROVEDORES = {
  simulado: {
    rotulo: "Sandbox Sirius",
    metodos: ["pix", "cartao"],
    configurado: () => true,
    aviso: "Provedor de teste: o PIX é um BR Code válido e o cartão é aprovado ou recusado por regra local."
  },
  stripe: {
    rotulo: "Stripe",
    metodos: ["cartao"],
    configurado: () => Boolean(process.env.STRIPE_SECRET_KEY),
    aviso: "Cartão via Stripe. Defina STRIPE_SECRET_KEY para habilitar."
  },
  mercadopago: {
    rotulo: "Mercado Pago",
    metodos: ["pix", "cartao"],
    configurado: () => Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN),
    aviso: "PIX e cartão via Mercado Pago. Defina MERCADOPAGO_ACCESS_TOKEN para habilitar."
  }
};

export function provedorAtual() {
  const p = PROVEDORES[PROVEDOR_ATUAL] || PROVEDORES.simulado;
  return {
    id: PROVEDORES[PROVEDOR_ATUAL] ? PROVEDOR_ATUAL : "simulado",
    rotulo: p.rotulo,
    metodos: p.metodos,
    configurado: p.configurado(),
    aviso: p.aviso
  };
}

export function listarProvedores() {
  return Object.entries(PROVEDORES).map(([id, p]) => ({
    id,
    rotulo: p.rotulo,
    metodos: p.metodos,
    configurado: p.configurado(),
    aviso: p.aviso
  }));
}

/* ---------- PIX: BR Code EMV ---------- */

function campo(id, valor) {
  const tam = String(valor.length).padStart(2, "0");
  return `${id}${tam}${valor}`;
}

export function crc16(texto) {
  let crc = 0xffff;
  for (let i = 0; i < texto.length; i++) {
    crc ^= texto.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function brCodePix({ chave = PIX_CHAVE, nome = PIX_NOME, cidade = PIX_CIDADE, valorCentavos, txid }) {
  const valor = (valorCentavos / 100).toFixed(2);
  const identificador = String(txid).replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***";
  const conta =
    campo("00", "br.gov.bcb.pix") +
    campo("01", chave) +
    campo("02", "Pedido Sirius Pratas");
  const payload =
    campo("00", "01") +
    campo("01", "12") +
    campo("26", conta) +
    campo("52", "0000") +
    campo("53", "986") +
    campo("54", valor) +
    campo("58", "BR") +
    campo("59", nome) +
    campo("60", cidade) +
    campo("62", campo("05", identificador)) +
    "6304";
  return payload + crc16(payload);
}

export function validarBrCode(payload) {
  if (!payload || payload.length < 30) return false;
  if (!payload.startsWith("000201")) return false;
  const corpo = payload.slice(0, -4);
  return payload.slice(-4) === crc16(corpo);
}

/* ---------- cartão ---------- */

export function luhn(numero) {
  const digitos = String(numero).replace(/\D/g, "");
  if (digitos.length < 12) return false;
  let soma = 0;
  let dobrar = false;
  for (let i = digitos.length - 1; i >= 0; i--) {
    let d = Number(digitos[i]);
    if (dobrar) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    soma += d;
    dobrar = !dobrar;
  }
  return soma % 10 === 0;
}

export function bandeira(numero) {
  const n = String(numero).replace(/\D/g, "");
  if (/^4/.test(n)) return "Visa";
  if (/^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/.test(n)) return "Mastercard";
  if (/^3[47]/.test(n)) return "Amex";
  if (/^(4011|4312|4389|5041|5066|5090|6277|6362|6363|650|6516|6550)/.test(n)) return "Elo";
  if (/^(606282|3841)/.test(n)) return "Hipercard";
  if (/^(36|38|30[0-5])/.test(n)) return "Diners";
  return "Cartão";
}

export function validarCartao({ numero, nome, validade, cvv }) {
  const digitos = String(numero || "").replace(/\D/g, "");
  if (!luhn(digitos)) throw new ErroPagamento("Número de cartão inválido.", "numero");
  if (!String(nome || "").trim() || String(nome).trim().length < 3) throw new ErroPagamento("Informe o nome impresso no cartão.", "nome");
  const m = /^(\d{2})\s*\/?\s*(\d{2,4})$/.exec(String(validade || "").trim());
  if (!m) throw new ErroPagamento("Validade no formato MM/AA.", "validade");
  const mes = Number(m[1]);
  const ano = Number(m[2].length === 2 ? "20" + m[2] : m[2]);
  if (mes < 1 || mes > 12) throw new ErroPagamento("Mês de validade inválido.", "validade");
  const agora = new Date();
  if (ano < agora.getFullYear() || (ano === agora.getFullYear() && mes < agora.getMonth() + 1)) {
    throw new ErroPagamento("Cartão vencido.", "validade");
  }
  const cvvDigitos = String(cvv || "").replace(/\D/g, "");
  const esperado = /^3[47]/.test(digitos) ? 4 : 3;
  if (cvvDigitos.length !== esperado) throw new ErroPagamento(`CVV deve ter ${esperado} dígitos.`, "cvv");
  return { digitos, final: digitos.slice(-4), bandeira: bandeira(digitos) };
}

/* ---------- cobranças ---------- */

export async function criarCobrancaPix({ pedido, valorCentavos }) {
  const provedor = provedorAtual();
  if (!provedor.metodos.includes("pix")) throw new ErroPagamento(`${provedor.rotulo} não aceita PIX.`);
  if (provedor.id === "mercadopago" && provedor.configurado) {
    const resposta = await fetch("https://api.mercadopago.com/v1/payments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN}`,
        "Content-Type": "application/json",
        "X-Idempotency-Key": pedido.numero
      },
      body: JSON.stringify({
        transaction_amount: valorCentavos / 100,
        description: `Pedido ${pedido.numero}`,
        payment_method_id: "pix",
        payer: { email: pedido.email }
      })
    });
    if (!resposta.ok) throw new ErroPagamento("Mercado Pago recusou a cobrança PIX.");
    const dados = await resposta.json();
    return {
      provedor: "mercadopago",
      referencia: String(dados.id),
      copiaECola: dados.point_of_interaction?.transaction_data?.qr_code || "",
      status: "pendente",
      detalhe: "Cobrança criada no Mercado Pago."
    };
  }
  const referencia = "PIX-" + randomBytes(6).toString("hex").toUpperCase();
  const copiaECola = brCodePix({ valorCentavos, txid: referencia });
  return {
    provedor: provedor.id,
    referencia,
    copiaECola,
    status: "pendente",
    detalhe: "BR Code EMV gerado localmente, com CRC16 conferido."
  };
}

export async function cobrarCartao({ pedido, valorCentavos, cartao }) {
  const dados = validarCartao(cartao);
  const provedor = provedorAtual();
  if (!provedor.metodos.includes("cartao")) throw new ErroPagamento(`${provedor.rotulo} não aceita cartão.`);
  if (!provedor.configurado) throw new ErroPagamento(`${provedor.rotulo} não está configurado neste servidor.`);

  if (provedor.id === "stripe") {
    const corpo = new URLSearchParams({
      amount: String(valorCentavos),
      currency: "usd",
      "payment_method[type]": "card",
      "payment_method[card][number]": dados.digitos,
      "payment_method[card][exp_month]": String(Number(String(cartao.validade).split("/")[0])),
      "payment_method[card][exp_year]": String(2000 + Number(String(cartao.validade).split("/")[1].slice(-2))),
      "payment_method[card][cvc]": String(cartao.cvv),
      confirm: "true",
      "automatic_payment_methods[enabled]": "false",
      "automatic_payment_methods[allow_redirects]": "never"
    });
    const resposta = await fetch("https://api.stripe.com/v1/payment_intents", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Idempotency-Key": pedido.numero
      },
      body: corpo
    });
    const dadosStripe = await resposta.json();
    const aprovado = dadosStripe.status === "succeeded";
    return {
      provedor: "stripe",
      referencia: dadosStripe.id || "stripe-erro",
      status: aprovado ? "aprovado" : "recusado",
      detalhe: dadosStripe.last_payment_error?.message || dadosStripe.status || "sem resposta",
      cartaoFinal: dados.final,
      cartaoBandeira: dados.bandeira
    };
  }

  if (provedor.id === "mercadopago") {
    const resposta = await fetch("https://api.mercadopago.com/v1/payments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN}`,
        "Content-Type": "application/json",
        "X-Idempotency-Key": pedido.numero
      },
      body: JSON.stringify({
        transaction_amount: valorCentavos / 100,
        description: `Pedido ${pedido.numero}`,
        token: cartao.token || "",
        installments: 1,
        payer: { email: pedido.email }
      })
    });
    const dadosMp = await resposta.json();
    const aprovado = dadosMp.status === "approved";
    return {
      provedor: "mercadopago",
      referencia: String(dadosMp.id || "mp-erro"),
      status: aprovado ? "aprovado" : "recusado",
      detalhe: dadosMp.status_detail || dadosMp.status || "sem resposta",
      cartaoFinal: dados.final,
      cartaoBandeira: dados.bandeira
    };
  }

  const referencia = "CARTAO-" + randomBytes(6).toString("hex").toUpperCase();
  const recusado = dados.final === "0002";
  return {
    provedor: "simulado",
    referencia,
    status: recusado ? "recusado" : "aprovado",
    detalhe: recusado ? "Recusado pela regra de teste (final 0002)." : "Aprovado pela regra de teste.",
    cartaoFinal: dados.final,
    cartaoBandeira: dados.bandeira
  };
}

export async function qrSvg(texto) {
  return QRCode.toString(texto, { type: "svg", margin: 1, width: 260, errorCorrectionLevel: "M" });
}
