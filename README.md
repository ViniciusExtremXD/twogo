# Twogo · protótipo do site

Página única em que a rolagem conduz uma animação 3D contínua. HTML, CSS e JavaScript puros, com WebGL2 sem bibliotecas e sem etapa de build.

**No ar:** https://viniciusextremxd.github.io/twogo/ (cada push na `main` publica)

## Roteiro

| Filme (`p` no `main.js`) | Capítulo | O que acontece |
|---|---|---|
| 0 a 15% | Abertura | Duas esferas de metal giram uma em volta da outra (*two*) |
| 15 a 37% | Encontro | As duas se fundem em uma |
| 37 a 57% | Mergulho | A câmera entra no metal e o fundo passa de escuro para claro |
| 53 a 75% | Serviços | Quatro gotas saem do metal; cada serviço que acende devolve uma |
| pausa em 76,8% | Médicos | O filme segura enquanto a fileira de fotos passa para o lado; a esfera rola embaixo dela |
| 77 a 100% | Contato | A esfera pousa como o ponto final de "twogo." |

A velocidade da rolagem estica o metal (*go*).

## Arquivos

- `main.js`: roteiro (tempos, câmera, textos, navegação)
- `scene.js`: cena 3D completa (computador), com a forma, a luz e o fundo que a leve também usa
- `scene-lite.js`: a mesma cena em malha, para celular, tablet e computador que não acompanha
- `styles.css`: com a cena ligada (`html.is-live`) tudo fica fixo; sem ela, seções empilhadas

## Acessibilidade e desempenho

- O filme sempre liga, mesmo com "reduzir movimento" no aparelho (decisão do Vinícius, 21/12/2026). Só abre a versão parada quem não tem WebGL2 ou placa de vídeo; `?movimento=1` força o filme até sem placa.
- O PageSpeed roda sem placa de vídeo, então mede a versão parada; a nota de SEO fica baixa enquanto houver `noindex`.
- Celular e tablet abrem a cena leve e um filme mais curto. O computador começa na completa e passa para a leve se engasgar.
- A resolução da cena cai sozinha se o aparelho não acompanhar, e a cena para com a aba escondida.

## Provisório (falta o material da Twogo)

- Logo em vetor, cores e fonte da marca
- Textos, lista de serviços, cases com números reais, fotos da equipe e clientes
- Fileira dos médicos: as 9 médicas, com foto e especialidade, vieram dos sites da Crescer Pediatria Integrada e da Dra. Bianca. Falta a Twogo confirmar a lista e a autorização de uso das fotos aqui
- Número do WhatsApp: o botão final abre `https://wa.me/` sem número
- Ao aprovar, tirar o `noindex` e o aviso "Protótipo · textos provisórios" do `index.html`
