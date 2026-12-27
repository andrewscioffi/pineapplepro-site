// O PIXEL DO CARDÁPIO DO BOCALLI (15/12/2026, o Andrews: "instala pra mim no cardapio digital os pixels de
// acompanhamento, entrada, tempo no site, carrinho ate final e checkout").
// O caminho de quem pede, em 5 sinais, cada um uma vez por visita:
//   - entrada .......... PageView (abriu o cardápio)
//   - tempo ............ TempoNaPagina aos 15, 30, 60 e 120 s com a página na tela (quem fica é quem quer)
//   - chegou ao total .. ViewContent (rolou até o resumo do pedido), com o valor
//   - carrinho ......... AddToCart (a 1ª vez que mexe na tábua: troca, adicional ou data), com o valor
//   - checkout ......... InitiateCheckout (tocou em "Enviar pedido pelo WhatsApp" com o pedido completo), com o valor
// A compra não passa por aqui: o Pix é na conversa do WhatsApp.
// Como no site da Pineapple (comum/pixel.js): imagem de 1 ponto, sem script de fora, só depois do "Pode medir".
// Mas com o pixel do Bocalli (config.js) e a escolha guardada à parte: o "sim" dado no site da Pineapple não vale aqui.
// Nunca vai nome, endereço, telefone, recado ou o texto do cartão; só a página, o evento e os números.
import { criarPixel } from '../comum/pixel.js';
import { guarda } from '../comum/acesso.js';

export const CHAVES = { escolha: 'bocalli:pixel', fbp: 'bocalli:fbp', fbc: 'bocalli:fbc' };
export const TEMPOS = [15, 30, 60, 120];
const PRODUTO = 'Tábua de Frios Bocalli';
const RX_PIXEL = /^\d{10,20}$/;
// A origem (15/12, o Andrews: "quero tambem que meça quem vem pelo link que esta no insta e nao passou pelo anuncio").
// Vai em todo sinal como cd[origem], só com estas palavras (nunca o texto que veio no link):
//   bio ...... o link da bio (?de=bio, ou o utm_content=link_in_bio que o próprio Instagram põe no link da bio)
//   story .... o link do story (?de=story)
//   direct ... o link mandado na conversa (?de=direct)
//   anuncio .. clique em anúncio (o fbclid ou utm_medium=paid), quando não é a bio
//   outro .... link copiado, WhatsApp, digitado
export const ORIGENS = ['bio', 'story', 'direct', 'anuncio', 'outro'];
export function origemDaVisita(busca) {
  const p = new URLSearchParams(busca ?? '');
  const de = (p.get('de') ?? '').toLowerCase();
  if (['bio', 'story', 'direct'].includes(de)) return de;
  if ((p.get('utm_content') ?? '').toLowerCase() === 'link_in_bio') return 'bio';
  if (p.get('fbclid') || (p.get('utm_medium') ?? '').toLowerCase() === 'paid') return 'anuncio';
  return 'outro';
}

const NADA = { ativo: false, escolha: () => null, escolher: () => false, entrada: () => false, tempo: () => false,
  fim: () => false, carrinho: () => false, checkout: () => false };

/** A medição do cardápio. Sem o número do pixel no config.js, não faz nada. */
export function criarMedicao({ pixelId, g, pagina, enviar, agora = Date.now }) {
  if (!RX_PIXEL.test(pixelId ?? '')) return NADA;
  const px = criarPixel({ g, pagina, enviar, agora, pixel: pixelId, chaves: CHAVES });
  const feitos = new Set();
  const valor = (v) => ({ value: Math.round(Number(v) * 100) / 100, currency: 'BRL' });
  const origem = origemDaVisita(pagina.search);
  const umaVez = (chave, evento, dados) => {
    if (feitos.has(chave) || !px.sinal(evento, { ...dados, origem })) return false;
    feitos.add(chave);
    return true;
  };
  return {
    ativo: true,
    escolha: px.escolha,
    escolher: px.escolher,
    entrada: () => umaVez('entrada', 'PageView'),
    tempo: (s) => TEMPOS.includes(s) && umaVez(`tempo-${s}`, 'TempoNaPagina', { segundos: s }),
    fim: (v) => umaVez('fim', 'ViewContent', { ...valor(v), content_name: PRODUTO }),
    carrinho: (v) => umaVez('carrinho', 'AddToCart', { ...valor(v), content_name: PRODUTO }),
    checkout: (v, itens) => umaVez('checkout', 'InitiateCheckout', { ...valor(v), num_items: Number(itens) || 1 }),
  };
}

// A CONTAGEM PRÓPRIA (16/12/2026, o Andrews: "Pode pôr"): para ver as visitas sem depender da Meta.
// Cada passo soma 1 no Supabase (Edge Function `cardapio`, supabase/migracao-019-cardapio-contagem.sql), sem identificar ninguém:
// vai só a loja, o passo e a origem (bio, story, direct, anuncio, outro). Nada de cookie, nome, aparelho ou o pedido.
// Não depende do "Pode medir": é só uma conta (como a do site do Alarmino). Cada passo 1 vez por aba (21/12, auditoria:
// antes, só a visita; os outros passos somavam de novo quando a página recarregava na mesma aba, como na volta do WhatsApp).
export const FUNCAO_CONTAGEM = 'https://foijkkdofcdzgohrixqm.supabase.co/functions/v1/cardapio';
export const PASSOS = ['visita', 'ficou_15s', 'chegou_total', 'montou', 'pediu'];

/** A contagem do cardápio. `aba` guarda só as marcas "esta aba já contou este passo"; o teste no Mac (localhost) não conta. */
export function criarContagem({ loja, aba, pagina, enviar }) {
  const feitos = new Set();
  const local = ['localhost', '127.0.0.1', ''].includes(pagina?.hostname ?? '');
  const origem = origemDaVisita(pagina?.search);
  return {
    contar(evento) {
      if (!PASSOS.includes(evento) || feitos.has(evento)) return false;
      feitos.add(evento);
      const chave = `${loja}:${evento}-contada`; // a da visita é a de sempre: bocalli:visita-contada
      if (aba.ler(chave)) return false;
      aba.por(chave, '1');
      if (local) return false;
      try { enviar(FUNCAO_CONTAGEM, JSON.stringify({ acao: 'evento', loja, evento, origem })); } catch { /* sem contagem */ }
      return true;
    },
  };
}

// O CAMINHO DE CADA VISITA (27/12/2026, o Andrews: "Pode fazer"): além de somar, grava os passos de cada visita em ordem.
// Vai um código sorteado na aba (some quando ela fecha), a origem, o passo, os segundos, o tamanho, a data ou o campo que
// faltou e o valor da tábua. Nunca o que a pessoa escreveu (nome, endereço, telefone, recado, cartão), cookie ou aparelho.
export const PASSOS_DO_CAMINHO = ['abriu', 'ficou', 'tamanho', 'troca', 'adicional', 'data', 'total', 'dados', 'faltou', 'enviou'];
const UMA_VEZ = new Set(['abriu', 'ficou', 'total', 'dados']);
const DETALHE = /^(P|M|G|[0-3][0-9]\/[01][0-9]|data|cartao|nome|endereco)$/;
const MAX_PASSOS = 60;

/** O caminho da visita. A aba guarda o código, a hora da 1ª abertura e o que já foi (recarregar continua o mesmo). */
export function criarCaminho({ loja, aba, pagina, enviar, sortear, agora = Date.now }) {
  const local = ['localhost', '127.0.0.1', ''].includes(pagina?.hostname ?? '');
  const origem = origemDaVisita(pagina?.search);
  const chave = `${loja}:caminho`;
  let estado = null;
  try { estado = JSON.parse(aba.ler(chave) ?? 'null'); } catch { /* guarda estragada: começa de novo */ }
  if (!estado?.visita) estado = { visita: sortear(), inicio: agora(), feitos: [], n: 0, ultimo: '' };
  return {
    passo(nome, detalhe, valor) {
      if (!PASSOS_DO_CAMINHO.includes(nome) || estado.n >= MAX_PASSOS) return false;
      const d = typeof detalhe === 'string' && DETALHE.test(detalhe) ? detalhe : undefined;
      const t = Number.isFinite(valor) ? Math.round(valor * 100) / 100 : undefined;
      const assinatura = [nome, d, t].join('|');
      if (UMA_VEZ.has(nome) ? estado.feitos.includes(nome) : assinatura === estado.ultimo) return false;
      if (UMA_VEZ.has(nome)) estado.feitos.push(nome);
      else estado.ultimo = assinatura;
      estado.n += 1;
      aba.por(chave, JSON.stringify(estado));
      if (local) return false;
      const corpo = { acao: 'passo', loja, visita: estado.visita, origem, passo: nome,
        s: Math.max(0, Math.round((agora() - estado.inicio) / 1000)), d, t };
      try { enviar(FUNCAO_CONTAGEM, JSON.stringify(corpo)); } catch { /* sem caminho */ }
      return true;
    },
  };
}

/** 16 letras de 0 a f, sorteadas. */
function sortearCodigo(janela) {
  const bytes = janela.crypto.getRandomValues(new Uint8Array(8));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** A guarda da aba (sessionStorage): some quando a aba fecha. */
function guardaDaAba(janela) {
  const ss = () => { try { return janela.sessionStorage ?? null; } catch { return null; } };
  return {
    ler: (k) => { try { return ss()?.getItem(k) ?? null; } catch { return null; } },
    por: (k, v) => { try { ss()?.setItem(k, v); return true; } catch { return false; } },
  };
}

/** O aviso do cardápio, no rodapé, com as cores do Bocalli. */
export function avisoHtml() {
  return `<div class="aviso-medir" role="dialog" aria-live="polite" aria-label="Medição dos anúncios">
  <p>Posso medir esta visita para a Meta (Facebook e Instagram)? Assim o Bocalli sabe quais anúncios ajudam de verdade. Vai só a página e o valor do pedido, sem nome, endereço ou telefone. <a href="../privacidade.html">Saiba mais</a></p>
  <div class="aviso-medir-botoes"><button type="button" data-medir="sim">Pode medir</button><button type="button" class="claro" data-medir="nao">Agora não</button></div>
</div>`;
}

/** Liga a medição na página: a contagem própria (sempre) e o pixel (só com o "Pode medir"):
 * o aviso (se ainda não escolheu), a entrada e o relógio do tempo na tela. */
export function ligarMedicao(doc, janela, pixelId, loja = 'bocalli') {
  const g = guarda(janela);
  // text/plain: o navegador não pergunta antes à função; keepalive manda mesmo saindo da página (o "pediu" abre o WhatsApp)
  const mandar = (url, corpo) => { janela.fetch?.(url, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body: corpo })?.catch?.(() => {}); };
  const c = criarContagem({ loja, aba: guardaDaAba(janela), pagina: janela.location, enviar: mandar });
  let caminho = null; // sem o sorteio do navegador (muito antigo), a contagem segue e o caminho fica de fora
  try { caminho = criarCaminho({ loja, aba: guardaDaAba(janela), pagina: janela.location, enviar: mandar, sortear: () => sortearCodigo(janela) }); } catch { caminho = null; }
  const passo = (nome, detalhe, valor) => caminho?.passo(nome, detalhe, valor) ?? false;
  const m = criarMedicao({ pixelId, g, pagina: janela.location,
    enviar: (u) => { const img = new janela.Image(1, 1); img.referrerPolicy = 'no-referrer'; img.src = u; } });
  const tudo = {
    ativo: m.ativo,
    passo,
    entrada: () => { c.contar('visita'); return m.entrada(); },
    tempo: (s) => { if (s >= 15) { c.contar('ficou_15s'); passo('ficou'); } return m.tempo(s); },
    fim: (v) => { c.contar('chegou_total'); passo('total', null, v); return m.fim(v); },
    carrinho: (v) => { c.contar('montou'); return m.carrinho(v); },
    checkout: (v, itens) => { c.contar('pediu'); passo('enviou', null, v); return m.checkout(v, itens); },
  };
  c.contar('visita');
  passo('abriu');
  // o tempo só conta com a página na tela; o marco que passou antes do "Pode medir" sai quando a pessoa deixar
  let segundos = 0;
  const relogio = janela.setInterval(() => {
    if (doc.visibilityState === 'hidden') return;
    segundos += 1;
    TEMPOS.filter((t) => t <= segundos).forEach((t) => tudo.tempo(t));
    if (segundos >= TEMPOS[TEMPOS.length - 1] + 30) janela.clearInterval(relogio);
  }, 1000);
  if (!m.ativo) return tudo;
  if (m.escolha()) { m.entrada(); return tudo; }
  if (!g.por('bocalli:teste', '1')) return tudo; // sem armazenamento: nem pergunta
  g.tirar('bocalli:teste');
  const caixa = doc.createElement('div');
  caixa.innerHTML = avisoHtml();
  const aviso = caixa.firstElementChild;
  aviso.addEventListener('click', (e) => {
    const b = e.target?.closest?.('[data-medir]');
    if (!b) return;
    m.escolher(b.dataset.medir);
    aviso.remove();
    m.entrada();
  });
  doc.body.append(aviso);
  return tudo;
}
