// O cardápio digital do Bocalli (15/12/2026): a tábua, as trocas (até 3), os adicionais, a data e o pedido.
// Nada é guardado nem enviado a servidor: o pedido vira uma mensagem pronta no WhatsApp do Bocalli.
// A data: qualquer dia, com 48 horas de antecedência (15/12, o Andrews: hoje 15 → do dia 17 em diante).
// 22/12: 3 tamanhos (P, M e G), cada um com o preço, a lista e a vitrine dele; a G abre escolhida, e ?tamanho=p|m abre direto
import { TABUA as COMPLETA } from './dados.js';
import { tabuaDeAgora } from './virada.js';
import { CONFIG } from './config.js';
import { ligarMedicao } from './medir.js';
import { limitesDaData, datasDeFesta, conferirDia, horaDeMaringa } from './datas.js';

// o pixel (15/12): entrada, tempo, chegou ao total, mexeu na tábua e mandou o pedido; só com o "Pode medir" (medir.js)
// e a contagem própria (16/12): os mesmos passos, sem nome, somados no Supabase, com ou sem o "Pode medir"
const medicao = ligarMedicao(document, window, CONFIG.pixel_id);
// 27/12: cada mexida também entra no caminho da visita (o passo e, quando tem, o tamanho ou o dia)
const mexeu = (passo, detalhe) => { medicao.carrinho(total()); medicao.passo(passo, detalhe, total()); };

const $ = (id) => document.getElementById(id);
const TABUA = tabuaDeAgora(COMPLETA);  // 30/12: na virada, só a G para 31/12 e 01/01 (virada.js)
const VIRADA = Boolean(TABUA.so_os_dias);
const brl = (v) => 'R$ ' + v.toFixed(2).replace('.', ',');
const mais = (v) => (v > 0 ? '+ ' + brl(v) : 'grátis');

const pedido = new URLSearchParams(location.search).get('tamanho');
const estado = {
  tamanho: TABUA.tamanhos.some((t) => t.id === pedido && !t.esgotada) ? pedido : TABUA.padrao,
  trocas: {}, adicionais: {}, textos: {}, data: null,  // data: 'AAAA-MM-DD'; textos: o do cartão escrito à mão
};
// trocas: { "gouda": {nome, preco} }   adicionais: { indice: quantidade }
const tam = () => TABUA.tamanhos.find((t) => t.id === estado.tamanho);
/** "Tábua de Frios Bocalli G (8 a 10 pessoas)": o nome que vai no resumo e na mensagem. */
const nomeDoPedido = () => `${TABUA.produto} ${tam().letra} (${tam().serve})`;

// ---------- os tamanhos (22/12) ----------
function desenharTamanhos() {
  const caixa = $('tamanhos');
  TABUA.tamanhos.forEach((t) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.id = t.id;
    b.innerHTML = '<strong></strong><span></span><small></small>';
    b.querySelector('strong').textContent = t.letra;
    b.querySelector('span').textContent = t.serve;
    b.querySelector('small').textContent = t.esgotada ? 'esgotada' : brl(t.preco);
    b.disabled = Boolean(t.esgotada);
    b.addEventListener('click', () => {
      if (t.id === estado.tamanho) return;
      estado.tamanho = t.id;
      estado.trocas = {};  // cada tamanho tem a lista dele: a troca de um não passa para o outro
      mostrarTamanho();
      atualizar();
      mexeu('tamanho', tam().letra);
    });
    caixa.append(b);
  });
}

/** O tamanho escolhido na tela: o botão marcado, quantas pessoas, o preço, a lista e a vitrine. */
function mostrarTamanho() {
  const t = tam();
  document.querySelectorAll('#tamanhos button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === t.id)));
  $('serve').textContent = `Serve de ${t.serve}`;
  $('preco-base').textContent = brl(t.preco);
  desenharGrupos();
  desenharVitrine();
}

/** As fotos e o vídeo do tamanho. A G já vem no index.html: só refaz quando o tamanho na vitrine é outro. */
function desenharVitrine() {
  const fotos = $('fotos');
  const t = tam();
  if (fotos.dataset.tamanho === t.id) return;
  fotos.dataset.tamanho = t.id;
  // quem pediu menos movimento no celular vê o vídeo parado, com o botão de tocar
  const calmo = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  fotos.innerHTML = t.midia.map((m, i) => (m.tipo === 'video'
    ? `<video src="${esc(m.src)}" poster="${esc(m.capa)}" aria-label="${esc(m.alt)}" width="1080" height="1440" muted loop playsinline preload="metadata"${calmo ? ' controls' : ' autoplay'}></video>`
    : `<img src="${esc(m.src)}" alt="${esc(m.alt)}" width="1350" height="1800"${i ? ' loading="lazy"' : ''}>`)).join('');
  fotos.scrollLeft = 0;
  $('pontos').innerHTML = t.midia.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('');
  fotos.querySelectorAll('video').forEach((v) => {
    v.muted = true;  // o vídeo criado pelo app.js só toca sozinho no celular se estiver mudo de verdade
    if (!calmo) v.play?.()?.catch?.(() => {});
  });
}

function desenharGrupos() {
  const caixa = $('grupos');
  caixa.textContent = '';
  tam().grupos.forEach((g) => {
    const bloco = document.createElement('div');
    bloco.className = 'grupo';
    bloco.innerHTML = `<h3>${esc(g.grupo)}</h3>`;
    g.itens.forEach((it) => {
      const linha = document.createElement('div');
      linha.className = 'item';
      // 22/12: o que não tem troca na tabela vem fixo, sem o "trocar" (torradas, palmito, caprese, morango, cereja...)
      if (!it.trocas.length) {
        linha.innerHTML = '<span class="nome" data-nome></span>';
        linha.querySelector('[data-nome]').textContent = it.nome;
        bloco.append(linha);
        return;
      }
      const id = 'troca-' + it.nome.replace(/\W+/g, '-');
      // 21/12 (auditoria): autocomplete="off" nas trocas, na data e no texto do cartão: quem volta do WhatsApp numa página
      // recarregada não recebe essas escolhas repostas pelo navegador (a tela mostrava a troca, e o pedido não tinha)
      linha.innerHTML = `
        <span class="nome" data-nome></span>
        <label class="trocar"><span class="sr">Trocar ${it.nome}</span>
          <select id="${id}" autocomplete="off"><option value="">trocar</option></select>
        </label>`;
      linha.querySelector('[data-nome]').textContent = it.nome;
      const sel = linha.querySelector('select');
      it.trocas.forEach((t, i) => {
        const o = document.createElement('option');
        o.value = String(i);
        o.textContent = `${t.nome} · ${mais(t.preco)}`;
        sel.append(o);
      });
      sel.addEventListener('change', () => {
        if (sel.value === '') delete estado.trocas[it.nome];
        else estado.trocas[it.nome] = it.trocas[Number(sel.value)];
        linha.classList.toggle('trocado', sel.value !== '');
        linha.querySelector('[data-nome]').innerHTML = sel.value === ''
          ? esc(it.nome)
          : `<s>${esc(it.nome)}</s> → <b>${esc(estado.trocas[it.nome].nome)}</b>`;
        atualizar();
        mexeu('troca');
      });
      bloco.append(linha);
    });
    caixa.append(bloco);
  });
}

function desenharAdicionais() {
  const caixa = $('adicionais');
  TABUA.adicionais.forEach((a, i) => {
    const linha = document.createElement('div');
    linha.className = 'adicional';
    linha.innerHTML = `<span class="nome"></span><span class="valor">${mais(a.preco)}</span>
      <span class="qtd"><button type="button" aria-label="tirar">−</button><output>0</output><button type="button" aria-label="pôr">+</button></span>`;
    linha.querySelector('.nome').textContent = a.nome;
    const [menos, , maisBtn] = linha.querySelector('.qtd').children;
    const saida = linha.querySelector('output');
    // o cartão escrito à mão: a caixa do texto aparece quando ele entra no pedido
    let caixaTexto = null;
    if (a.texto) {
      caixaTexto = document.createElement('label');
      caixaTexto.className = 'texto-adicional';
      caixaTexto.hidden = true;
      caixaTexto.innerHTML = '<span></span><textarea autocomplete="off" maxlength="200" rows="3" placeholder="Ex.: Feliz Natal! Com carinho, Ana e Pedro"></textarea>';
      caixaTexto.querySelector('span').textContent = a.texto;
      caixaTexto.querySelector('textarea').addEventListener('input', (e) => { estado.textos[i] = e.target.value; $('falta').textContent = ''; });
    }
    const mudar = (d) => {
      const q = Math.min(Math.max((estado.adicionais[i] || 0) + d, 0), a.max || 5);
      if (q) estado.adicionais[i] = q; else delete estado.adicionais[i];
      saida.textContent = q;
      linha.classList.toggle('on', q > 0);
      if (d > 0) mexeu('adicional');
      if (caixaTexto) {
        caixaTexto.hidden = q === 0;
        if (q > 0) caixaTexto.querySelector('textarea').focus();
      }
      atualizar();
    };
    menos.addEventListener('click', () => mudar(-1));
    maisBtn.addEventListener('click', () => mudar(1));
    caixa.append(linha);
    if (caixaTexto) caixa.append(caixaTexto);
  });
}

// ---------- a data (qualquer dia, com antecedência; cada festa com o seu prazo: datas.js) ----------
const doisDig = (n) => String(n).padStart(2, '0');

/** "24/12 (quinta) · Natal · entrega até as 14h" ou "20/12 (domingo) · o horário a gente combina". */
function rotuloDaData(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  const dia = new Date(a, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'long' });
  const especial = TABUA.datas_especiais[`${doisDig(m)}-${doisDig(d)}`];
  return `${doisDig(d)}/${doisDig(m)} (${dia})` + (especial ? ` · ${especial}` : ' · o horário a gente combina');
}

// as datas de Natal e Ano-Novo como atalho (15/12, o Andrews: "ênfase nas datas que estavam definidas")
// 21/12: a festa sai do atalho quando o prazo dela fecha (Natal em 22/12; Réveillon e Ano-Novo em 29/12)
// 21/12 (auditoria): os atalhos são refeitos no relógio de agora ao escolher uma data e ao voltar para a aba
// (a aba aberta em 22/12 à noite ainda mostrava o Natal depois da meia-noite); com as mesmas festas, os botões ficam
function desenharFestas(agora = horaDeMaringa()) {
  const campo = $('data');
  const rapidas = $('datas-rapidas');
  const festas = datasDeFesta(TABUA, agora);
  const naTela = [...rapidas.querySelectorAll('button')].map((b) => b.dataset.iso).join();
  if (naTela !== festas.map((f) => f.iso).join()) {
    rapidas.textContent = '';
    festas.forEach(({ iso, rotulo }) => {
      const [, m, d] = iso.split('-');
      const [festa, hora] = rotulo.split(' · ');
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.iso = iso;
      b.innerHTML = `<strong>${d}/${m}</strong><span></span><small></small>`;
      b.querySelector('span').textContent = festa;
      b.querySelector('small').textContent = hora;
      b.addEventListener('click', () => { campo.value = iso; campo.dispatchEvent(new Event('change')); });
      rapidas.append(b);
    });
  }
  rapidas.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.iso === campo.value)));
  $('bloco-festas').hidden = festas.length === 0;
  // 21/12 (auditoria): sem festa para pedir (de 30/12 em diante), o título fala só do dia que a pessoa quiser
  const titulo = document.querySelector('h1 small');
  if (!festas.length && titulo) titulo.textContent = 'Para o dia que você quiser';
  if (VIRADA && titulo) titulo.textContent = festas.length ? 'Últimas tábuas G da virada' : 'Esgotado para 31/12 e 01/01';
  if (VIRADA && !festas.length) $('nota-data').textContent = `Esgotado para 31/12 e 01/01. ${TABUA.volta_texto}`;
}

function ligarData() {
  const campo = $('data');
  const { min, max } = limitesDaData(TABUA);
  campo.min = min; campo.max = max;
  desenharFestas();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    const agora = horaDeMaringa();
    const lim = limitesDaData(TABUA, agora);
    campo.min = lim.min; campo.max = lim.max;
    desenharFestas(agora);
  });
  campo.addEventListener('change', () => {
    // 21/12 (auditoria): o dia é conferido no relógio de agora, não no da hora em que a aba abriu,
    // e no horário de Brasília, qualquer que seja o fuso do celular (as outras contas do datas.js já usam esse relógio)
    const agora = horaDeMaringa();
    desenharFestas(agora);
    const v = campo.value;
    if (!v) { estado.data = null; $('nota-data').textContent = ''; atualizar(); return; }
    const lim = limitesDaData(TABUA, agora);
    campo.min = lim.min; campo.max = lim.max;
    const r = conferirDia(TABUA, v, agora);
    if (!r.ok) {
      estado.data = null;
      $('nota-data').textContent = r.motivo;
    } else {
      estado.data = { id: v, rotulo: rotuloDaData(v) };
      $('nota-data').textContent = estado.data.rotulo;
    }
    atualizar();
    if (estado.data) mexeu('data', `${v.slice(8)}/${v.slice(5, 7)}`);
  });
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function total() {
  let t = tam().preco;
  Object.values(estado.trocas).forEach((x) => { t += x.preco; });
  Object.entries(estado.adicionais).forEach(([i, q]) => { t += TABUA.adicionais[i].preco * q; });
  return Math.round(t * 100) / 100;
}

function atualizar() {
  const n = Object.keys(estado.trocas).length;
  $('contador').textContent = `${n} de ${TABUA.max_trocas} trocas`;
  $('contador').classList.toggle('cheio', n >= TABUA.max_trocas);
  // com 3 trocas, os outros itens não trocam mais (só o que já foi trocado pode mudar ou voltar)
  document.querySelectorAll('#grupos select').forEach((sel) => {  // 22/12: o item fixo não tem o "trocar"
    sel.disabled = n >= TABUA.max_trocas && sel.value === '';
  });

  const linhas = [`<div><span>${esc(nomeDoPedido())}</span><span>${brl(tam().preco)}</span></div>`];
  Object.entries(estado.trocas).forEach(([sai, x]) => {
    linhas.push(`<div class="sub"><span>troca: ${esc(sai)} → ${esc(x.nome)}</span><span>${mais(x.preco)}</span></div>`);
  });
  Object.entries(estado.adicionais).forEach(([i, q]) => {
    const a = TABUA.adicionais[i];
    linhas.push(`<div class="sub"><span>${q}× ${esc(a.nome)}</span><span>${mais(a.preco * q)}</span></div>`);
  });
  linhas.push(`<div class="sub"><span>Entrega (${esc($('cidade').value)})</span><span>grátis</span></div>`);
  $('linhas').innerHTML = linhas.join('');
  $('total').textContent = brl(total());
  $('falta').textContent = '';
}

/** Quantos itens vão no pedido: a tábua e cada adicional. */
const itens = () => 1 + Object.values(estado.adicionais).reduce((s, q) => s + q, 0);

/** O que falta para mandar o pedido: [a frase, o campo para levar a pessoa até ele] (17/12: a frase aparecia longe do campo). */
function falta() {
  // 21/12 (auditoria): o dia escolhido vale no relógio de agora (a aba aberta em 22/12 à noite ainda mandava o Natal em 23/12)
  if (estado.data) {
    const r = conferirDia(TABUA, estado.data.id);
    if (!r.ok) { $('data').dispatchEvent(new Event('change')); return [r.motivo, $('data')]; }
  }
  if (!estado.data && VIRADA) {
    const botao = $('datas-rapidas').querySelector('button');
    return botao ? ['Escolha o dia da entrega.', botao] : [`Esgotado para 31/12 e 01/01. ${TABUA.volta_texto}`, null];
  }
  if (!estado.data) return ['Escolha a data da entrega (com 48 horas de antecedência).', $('data')];
  const semTexto = TABUA.adicionais.findIndex((a, i) => a.texto && estado.adicionais[i] && !(estado.textos[i] || '').trim());
  if (semTexto >= 0) return ['Escreva o que vai no cartão.', [...document.querySelectorAll('#adicionais textarea')].find((t) => t.offsetParent && !t.value.trim())];
  if ($('nome').value.trim().length < 2) return ['Escreva o seu nome.', $('nome')];
  if ($('endereco').value.trim().length < 6) return ['Escreva o endereço de entrega.', $('endereco')];
  return ['', null];
}

function mensagem() {
  const l = [`Olá! Quero encomendar a ${nomeDoPedido()}.`, '', `📅 Data: ${estado.data.rotulo}`];
  const tr = Object.entries(estado.trocas);
  if (tr.length) {
    l.push('', '🔄 Trocas:');
    tr.forEach(([sai, x]) => l.push(`• ${sai} → ${x.nome} (${mais(x.preco)})`));
  }
  const ad = Object.entries(estado.adicionais);
  if (ad.length) {
    l.push('', '➕ Adicionais:');
    ad.forEach(([i, q]) => {
      l.push(`• ${q}× ${TABUA.adicionais[i].nome} (${mais(TABUA.adicionais[i].preco * q)})`);
      const t = (estado.textos[i] || '').trim();
      if (TABUA.adicionais[i].texto && t) l.push(`  ✉️ No cartão: "${t}"`);
    });
  }
  l.push('', `👤 Nome: ${$('nome').value.trim()}`, `📍 Endereço: ${$('endereco').value.trim()} · ${$('cidade').value}`);
  const r = $('recado').value.trim();
  if (r) l.push(`📝 Recado: ${r}`);
  l.push('', `💰 Total: ${brl(total())} (entrega grátis)`, '', 'Vou pagar e te mando o comprovante aqui.');
  return l.join('\n');
}

async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); return true; } catch { /* segue */ }
  const area = document.createElement('textarea');
  area.value = texto; area.setAttribute('readonly', ''); area.style.position = 'fixed'; area.style.opacity = '0';
  document.body.append(area); area.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  area.remove();
  return ok;
}

/** O link do WhatsApp com o pedido já escrito. 17/12: direto no api.whatsapp.com, porque o wa.me troca os emojis por "�" ao redirecionar. */
export const linkDoWhatsApp = (numero, texto) => `https://api.whatsapp.com/send?phone=${numero}&text=${encodeURIComponent(texto)}`;

function enviar() {
  const [f, campo] = falta();
  if (f) {
    medicao.passo('faltou', campo?.tagName === 'TEXTAREA' ? 'cartao' : campo?.id); // só qual campo, nunca o que foi escrito
    $('falta').textContent = f;
    if (campo) { campo.scrollIntoView({ block: 'center' }); campo.focus({ preventScroll: true }); }
    return;
  }
  medicao.checkout(total(), itens());
  // 17/12: abre uma vez só, na mesma aba. O window.open com 'noopener' sempre devolve null, então a volta para o
  // location.href abria o WhatsApp 2 vezes; e o navegador de dentro do Instagram costuma barrar a aba nova.
  location.href = linkDoWhatsApp(CONFIG.whatsapp, mensagem());
}

function ligarPagamento() {
  if (CONFIG.pix_chave) {
    $('bloco-pix').hidden = false;
    $('sem-pix').textContent = 'Prefere cartão? Peça o link na conversa.';
    $('pix-chave').textContent = CONFIG.pix_chave;
    $('pix-nome').textContent = CONFIG.pix_nome ? `Favorecido: ${CONFIG.pix_nome}` : '';
    $('copiar-pix').addEventListener('click', async () => {
      const ok = await copiar(CONFIG.pix_chave);
      $('copiar-pix').textContent = ok ? 'copiada!' : 'copie à mão';
    });
  }
  $('enviar').addEventListener('click', enviar);
  // começou a preencher a entrega: só o aviso de que começou, 1 vez
  ['nome', 'endereco'].forEach((id) => $(id).addEventListener('input', () => medicao.passo('dados')));
}

/** Chegou ao total do pedido (o fim da página): o sinal sai quando o resumo aparece na tela. */
function ligarFimDaPagina() {
  if (!('IntersectionObserver' in window)) return;   // 16/12: o "chegou ao total" conta mesmo sem o pixel (a contagem própria)
  new IntersectionObserver((vistos) => {
    if (vistos.some((v) => v.isIntersecting)) medicao.fim(total());
  }, { threshold: 0.6 }).observe($('total'));
}

function ligarFotos() {
  const fotos = $('fotos');
  fotos.addEventListener('scroll', () => {
    const i = Math.round(fotos.scrollLeft / fotos.clientWidth);
    [...$('pontos').children].forEach((p, k) => p.classList.toggle('on', k === i));  // 22/12: os pontos mudam com o tamanho
  }, { passive: true });
}

$('max-trocas').textContent = TABUA.max_trocas;
$('nota-mix').textContent = TABUA.nota_mix;
desenharTamanhos();
mostrarTamanho();
desenharAdicionais();
ligarData();
if (VIRADA) {  // sem calendário e sem troca: só os botões de 31/12 e 01/01
  $('data').closest('label').hidden = true;
  $('bloco-festas').parentNode.querySelector('.dica').hidden = true;
  $('grupos').parentNode.querySelector('.dica').hidden = true;
  $('contador').hidden = true;
  $('bloco-festas').querySelector('.festas-titulo').textContent = 'Réveillon e Ano-Novo';
}
ligarPagamento();
ligarFotos();
ligarFimDaPagina();
$('cidade').addEventListener('change', atualizar);
atualizar();
