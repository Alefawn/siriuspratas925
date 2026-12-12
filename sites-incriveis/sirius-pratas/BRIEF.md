# BRIEF — Sirius US, reconstruída como experiência de rolagem

Status: **construída e verificada em 15/11/2026** (screenshots em `verificacao/`). Catálogo, banco e área do funcionário em 15/11/2026 — ver `LEIA-ME.md`. Marca própria SIRIUS desde 15/11/2026.

## As 7 respostas (proposta, a confirmar)

1. **O que é e pra quem é** — Sirius US: joalheria de charms que se montam no bracelete.
   Visita quem presenteia e quem coleciona, 25–45, comprando online nos EUA.
2. **Vibe (3–5 palavras)** — ourivesaria noturna, íntima, precisa, luminosa.
   Referências fora de site: vitrine de joalheria às 22h (luz pontual no metal, resto no escuro);
   macrofotografia de revista de joalheria; caixa de música aberta.
3. **Caminho do visitante** — abertura (bracelete vazio girando) → "Say it, Engrave it, Give it"
   → o bracelete se monta charm por charm → coleções (Disney, Zodíaco, Star & Planet, Talisman, Holiday)
   → a gravação → presentes e preços → fechamento com uma chamada só.
4. **O que precisa acreditar** — "O bracelete só existe quando eu escolho o que vai nele — e isso é
   fácil, bonito e meu."
5. **Energia e O momento** — calma na abertura e nas coleções; intensa na montagem e na gravação.
   **Pico único:** a montagem do bracelete — cena presa por 5 telas, cada charm desce e encaixa no fio,
   com o preço real aparecendo ao lado.
6. **O que nenhuma outra faz (movimento-assinatura)** — a gravação ao vivo: o visitante digita um nome
   e a rolagem passa uma ponta de gravação sobre a placa de metal, escrevendo o nome na superfície.
7. **Materiais existentes** — logo oficial Sirius (SVG, Wikimedia Commons), textos, preços e links
   reais puxados do próprio site (ver `MATERIAIS.md`). Sem depoimento inventado, sem número inventado.

## Jornada em 7 cenas

| # | Cena | Vê | Sente | Passa a acreditar |
|---|---|---|---|---|
| 1 | Abertura | bracelete vazio girando no escuro, logo, título em serifa | silêncio caro | isto é joalheria, não e-commerce |
| 2 | A tese | "FROM YOUR HEART TO THEIRS" em três tempos | intimidade | a peça começa vazia e é minha |
| 3 | O pico: a montagem | cena presa, charms descem e encaixam, preço real ao lado | desejo | montar é fácil e é o produto |
| 4 | Coleções | trilho horizontal de coleções reais | descoberta | tem uma para cada pessoa minha |
| 5 | A gravação | nome digitado, ponta de gravação risca o metal | posse | a peça é única porque tem meu texto |
| 6 | Preços e presentes | lista tipográfica real, faixas de preço | confiança | cabe no meu orçamento |
| 7 | Fechamento | uma chamada só, rodapé completo | decisão | sei exatamente o próximo passo |

Curva de energia: 1 calma · 2 calma-morna · 3 **pico** · 4 média · 5 alta · 6 baixa · 7 resolvida.

## Movimento-assinatura

Gravação ao vivo: `<input>` real + `<canvas>`/SVG que desenha o traço da ponta de gravação sobre a
placa conforme `--progresso` da cena fixa. Sem biblioteca, código na própria página.

## Direção visual

- Paleta: obsidiana quente `#0C0A09`, marfim `#F3EDE4`, acento rosa Sirius `#E5007D` (poucas vezes).
  Metal prateado como textura (gradiente de aço), nunca como cor de marca.
- Tipografia: display serifada de alto contraste + sans neutra para leitura. Dupla ainda a fechar,
  diferente de qualquer build anterior registrado em `construcoes.md`.
- Sem foto de produto: os packshots do site estão atrás de Cloudflare e não existem no Wayback
  (verificado). A página vive com metal desenhado em SVG/código — nada de foto falsa.

## Pendências

- Confirmação das 7 respostas.
- Confirmar que a ausência de fotos de produto é aceitável (ou o usuário fornece os arquivos).
