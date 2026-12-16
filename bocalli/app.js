// O cardápio digital do Bocalli (15/12/2026): a tábua, as trocas (até 3), os adicionais, a data e o pedido.
// Nada é guardado nem enviado a servidor: o pedido vira uma mensagem pronta no WhatsApp do Bocalli.
// A data: qualquer dia, com 48 horas de antecedência (15/12, o Andrews: hoje 15 → do dia 17 em diante).
import { TABUA } from './dados.js';
import { CONFIG } from './config.js';
import { ligarMedicao } from './medir.js';

// o pixel (15/12): entrada, tempo, chegou ao total, mexeu na tábua e mandou o pedido; só com o "Pode medir" (medir.js)
// e a contagem própria (16/12): os mesmos passos, sem nome, somados no Supabase, com ou sem o "Pode medir"
const medicao = ligarMedicao(document, window, CONFIG.pixel_id);
const mexeu = () => medicao.carrinho(total());

const $ = (id) => document.getElementById(id);
const brl = (v) => 'R$ ' + v.toFixed(2).replace('.', ',');
const mais = (v) => (v > 0 ? '+ ' + brl(v) : 'grátis');

const estado = { trocas: {}, adicionais: {}, textos: {}, data: null };  // data: 'AAAA-MM-DD'; textos: o do cartão escrito à mão
// trocas: { "gouda": {nome, preco} }   adicionais: { indice: quantidade }

function desenharGrupos() {
  const caixa = $('grupos');
  TABUA.grupos.forEach((g) => {
    const bloco = document.createElement('div');
    bloco.className = 'grupo';
    bloco.innerHTML = `<h3>${g.grupo}</h3>`;
    g.itens.forEach((it) => {
      const linha = document.createElement('div');
      linha.className = 'item';
      const id = 'troca-' + it.nome.replace(/\W+/g, '-');
      linha.innerHTML = `
        <span class="nome" data-nome></span>
        <label class="trocar"><span class="sr">Trocar ${it.nome}</span>
          <select id="${id}"><option value="">trocar</option></select>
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
        mexeu();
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
      caixaTexto.innerHTML = '<span></span><textarea maxlength="200" rows="3" placeholder="Ex.: Feliz Natal! Com carinho, Ana e Pedro"></textarea>';
      caixaTexto.querySelector('span').textContent = a.texto;
      caixaTexto.querySelector('textarea').addEventListener('input', (e) => { estado.textos[i] = e.target.value; $('falta').textContent = ''; });
    }
    const mudar = (d) => {
      const q = Math.min(Math.max((estado.adicionais[i] || 0) + d, 0), a.max || 5);
      if (q) estado.adicionais[i] = q; else delete estado.adicionais[i];
      saida.textContent = q;
      linha.classList.toggle('on', q > 0);
      if (d > 0) mexeu();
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

// ---------- a data (qualquer dia, com antecedência) ----------
const doisDig = (n) => String(n).padStart(2, '0');
const isoLocal = (d) => `${d.getFullYear()}-${doisDig(d.getMonth() + 1)}-${doisDig(d.getDate())}`;
const somarDias = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };

/** O primeiro e o último dia que dá para pedir, a partir de hoje (no relógio de quem pede). */
export function limitesDaData(hoje = new Date()) {
  return { min: isoLocal(somarDias(hoje, TABUA.antecedencia_dias)), max: isoLocal(somarDias(hoje, TABUA.dias_a_frente)) };
}

/** "24/12 (quinta) · Natal · entrega até as 14h" ou "20/12 (domingo) · o horário a gente combina". */
function rotuloDaData(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  const dia = new Date(a, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'long' });
  const especial = TABUA.datas_especiais[`${doisDig(m)}-${doisDig(d)}`];
  return `${doisDig(d)}/${doisDig(m)} (${dia})` + (especial ? ` · ${especial}` : ' · o horário a gente combina');
}

/** As datas de festa que ainda dá para pedir (a próxima de cada uma, dentro dos limites), em ordem. */
export function datasDeFesta(hoje = new Date()) {
  const { min, max } = limitesDaData(hoje);
  return Object.entries(TABUA.datas_especiais).map(([md, rotulo]) => {
    let iso = `${hoje.getFullYear()}-${md}`;
    if (iso < min) iso = `${hoje.getFullYear() + 1}-${md}`;
    return { iso, rotulo };
  }).filter((d) => d.iso >= min && d.iso <= max).sort((a, b) => a.iso.localeCompare(b.iso));
}

function ligarData() {
  const campo = $('data');
  const { min, max } = limitesDaData();
  campo.min = min; campo.max = max;
  // as datas de Natal e Ano-Novo como atalho (15/12, o Andrews: "ênfase nas datas que estavam definidas")
  const rapidas = $('datas-rapidas');
  const festas = datasDeFesta();
  festas.forEach(({ iso, rotulo }) => {
    const [, m, d] = iso.split('-');
    const [festa, hora] = rotulo.split(' · ');
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.iso = iso;
    b.setAttribute('aria-pressed', 'false');
    b.innerHTML = `<strong>${d}/${m}</strong><span></span><small></small>`;
    b.querySelector('span').textContent = festa;
    b.querySelector('small').textContent = hora;
    b.addEventListener('click', () => { campo.value = iso; campo.dispatchEvent(new Event('change')); });
    rapidas.append(b);
  });
  $('bloco-festas').hidden = festas.length === 0;
  campo.addEventListener('change', () => {
    rapidas.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.iso === campo.value)));
    const v = campo.value;
    if (!v) { estado.data = null; $('nota-data').textContent = ''; atualizar(); return; }
    if (v < min || v > max) {
      estado.data = null;
      const [a, m, d] = min.split('-');
      $('nota-data').textContent = v < min ? `Precisamos de 48 horas: o primeiro dia livre é ${d}/${m}.` : 'Esse dia ainda está longe: chama no WhatsApp que a gente vê.';
    } else {
      estado.data = { id: v, rotulo: rotuloDaData(v) };
      $('nota-data').textContent = estado.data.rotulo;
    }
    atualizar();
    if (estado.data) mexeu();
  });
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function total() {
  let t = TABUA.preco;
  Object.values(estado.trocas).forEach((x) => { t += x.preco; });
  Object.entries(estado.adicionais).forEach(([i, q]) => { t += TABUA.adicionais[i].preco * q; });
  return Math.round(t * 100) / 100;
}

function atualizar() {
  const n = Object.keys(estado.trocas).length;
  $('contador').textContent = `${n} de ${TABUA.max_trocas} trocas`;
  $('contador').classList.toggle('cheio', n >= TABUA.max_trocas);
  // com 3 trocas, os outros itens não trocam mais (só o que já foi trocado pode mudar ou voltar)
  document.querySelectorAll('#grupos .item').forEach((l) => {
    const sel = l.querySelector('select');
    sel.disabled = n >= TABUA.max_trocas && sel.value === '';
  });

  const linhas = [`<div><span>${esc(TABUA.produto)}</span><span>${brl(TABUA.preco)}</span></div>`];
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

function falta() {
  if (!estado.data) return 'Escolha a data da entrega (com 48 horas de antecedência).';
  const semTexto = TABUA.adicionais.findIndex((a, i) => a.texto && estado.adicionais[i] && !(estado.textos[i] || '').trim());
  if (semTexto >= 0) return 'Escreva o que vai no cartão.';
  if ($('nome').value.trim().length < 2) return 'Escreva o seu nome.';
  if ($('endereco').value.trim().length < 6) return 'Escreva o endereço de entrega.';
  return '';
}

function mensagem() {
  const l = [`Olá! Quero encomendar a ${TABUA.produto}.`, '', `📅 Data: ${estado.data.rotulo}`];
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

/** O link do WhatsApp com o pedido já escrito. */
export const linkDoWhatsApp = (numero, texto) => `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;

function enviar() {
  const f = falta();
  if (f) { $('falta').textContent = f; return; }
  medicao.checkout(total(), itens());
  const link = linkDoWhatsApp(CONFIG.whatsapp, mensagem());
  if (!window.open(link, '_blank', 'noopener')) location.href = link;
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
  const pontos = [...$('pontos').children];
  fotos.addEventListener('scroll', () => {
    const i = Math.round(fotos.scrollLeft / fotos.clientWidth);
    pontos.forEach((p, k) => p.classList.toggle('on', k === i));
  }, { passive: true });
}

$('max-trocas').textContent = TABUA.max_trocas;
$('preco-base').textContent = brl(TABUA.preco);
desenharGrupos();
desenharAdicionais();
ligarData();
ligarPagamento();
ligarFotos();
ligarFimDaPagina();
$('cidade').addEventListener('change', atualizar);
atualizar();
