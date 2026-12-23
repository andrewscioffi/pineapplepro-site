// O ACESSO DO PINE COST PRO (12/11/2026). O Andrews: "Pagou, recebe já o acesso... é ele que vai gerar todo o serviço."
// Quem compra a ficha técnica no site usa a ferramenta (app/) sozinho, sem passar pelo Direct.
//
// O caminho: a Stripe → pagamento-confirmado/?cs=... → a função `pinecost` do Supabase confere a sessão NA STRIPE e devolve
// um código de acesso → ele fica guardado neste navegador → a ferramenta abre com as fichas da pessoa, e a cozinha dela
// fica salva no Supabase (para não se perder) e neste navegador.
// O que fica no navegador (localStorage, liberado pelo Andrews em 12/11): o código de acesso, a cozinha e os guias já vistos.
// Nada de nome, telefone ou CPF. A função e as tabelas: supabase/funcoes/pinecost/ e supabase/migracao-007-pine-cost-no-site.sql.

export const FUNCAO = 'https://foijkkdofcdzgohrixqm.supabase.co/functions/v1/pinecost';
export const FICHAS_GRATIS = 3; // sem compra, a cozinha da pessoa tem até 3 fichas (a conta grátis, sem o preço certo)
const RX_TOKEN = /^[0-9a-f]{64}$/;
const CHAVES = { acesso: 'pinecost:acesso', cozinha: 'pinecost:minha-cozinha', guia: 'pinecost:guia:', proposto: 'pinecost:acesso-novo', fichas: 'pinecost:fichas' };

/** O navegador pode bloquear o localStorage (aba anônima, Safari): tudo aqui funciona sem ele, só não lembra. */
export function guarda(janela = globalThis) {
  const ls = () => { try { return janela.localStorage ?? null; } catch { return null; } };
  return {
    ler: (k) => { try { return ls()?.getItem(k) ?? null; } catch { return null; } },
    por: (k, v) => { try { const l = ls(); if (!l) return false; l.setItem(k, v); return true; } catch { return false; } },
    tirar: (k) => { try { ls()?.removeItem(k); } catch { /* sem guarda */ } },
  };
}

export const tokenValido = (t) => typeof t === 'string' && RX_TOKEN.test(t);

/** O código de acesso: o do link (?acesso=..., que some da barra) ou o guardado. Guarda o do link. */
export function lerAcesso(janela = globalThis, g = guarda(janela)) {
  const loc = janela.location;
  const doLink = new URLSearchParams(loc?.search ?? '').get('acesso');
  if (tokenValido(doLink)) {
    g.por(CHAVES.acesso, doLink);
    try { janela.history?.replaceState(null, '', `${loc.pathname}${loc.hash ?? ''}`); } catch { /* fica na barra */ }
    return doLink;
  }
  const guardado = g.ler(CHAVES.acesso);
  return tokenValido(guardado) ? guardado : null;
}
export const guardarAcesso = (token, g = guarda()) => (tokenValido(token) ? g.por(CHAVES.acesso, token) : false);
export const esquecerAcesso = (g = guarda()) => g.tirar(CHAVES.acesso);

/** O link que abre a ferramenta em outro aparelho (a pessoa guarda). */
export const linkDeAcesso = (token, origem = globalThis.location?.origin ?? 'https://pineapplepro.com.br') => `${origem}/app/?acesso=${token}`;

/**
 * 21/12 (auditoria): o código de acesso da compra nova sai deste navegador, e fica guardado ANTES de pedir. Se a resposta da
 * função se perde (recarregou no meio, o sinal caiu), recarregar a página manda o mesmo código, e a função devolve o acesso a ele.
 * Outro navegador não tem o código, então continua sem o acesso. Sem armazenamento não adianta: null (a função sorteia, como antes).
 */
export function codigoProposto(g = guarda(), cripto = globalThis.crypto) {
  const guardado = g.ler(CHAVES.proposto);
  if (tokenValido(guardado)) return guardado;
  const novo = [...cripto.getRandomValues(new Uint8Array(32))].map((x) => x.toString(16).padStart(2, '0')).join('');
  return g.por(CHAVES.proposto, novo) ? novo : null;
}
export const esquecerProposto = (g = guarda()) => g.tirar(CHAVES.proposto);

// 21/12 (auditoria): com o sinal ruim, a chamada não fica pendurada para sempre (a tela parada em "Montando a cozinha…" ou a
// confirmação em branco). O salvar fica sem limite: um salvar lento que deu certo não pode virar "a versão mudou" na próxima vez.
const LIMITE_MS = { ativar: 25000, carregar: 10000 };

/** Fala com a função. Devolve o JSON (com ok) ou { ok: false, porque: 'rede' } (sem internet, ou passou do tempo). */
export async function pedir(corpo, buscar = globalThis.fetch, ms = LIMITE_MS[corpo?.acao]) {
  try {
    // o iPhone antigo (Safari antes do 16) não tem o AbortSignal.timeout: lá a chamada vai sem limite, como antes
    const sinal = ms ? globalThis.AbortSignal?.timeout?.(ms) : undefined;
    const r = await buscar(FUNCAO, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo), ...(sinal ? { signal: sinal } : {}) });
    const j = await r.json().catch(() => ({}));
    return { ok: false, ...j, status: r.status };
  } catch {
    return { ok: false, porque: 'rede' };
  }
}
/** Libera a compra: com o acesso guardado (token), soma nele; sem ele, manda o código proposto (novo) por este navegador. */
export const ativar = (cs, token, buscar, { novo = null } = {}) => pedir({ acao: 'ativar', cs, ...(tokenValido(token) ? { token } : tokenValido(novo) ? { novo } : {}) }, buscar);
export const carregar = (token, buscar) => pedir({ acao: 'carregar', token }, buscar);
export const salvarNaNuvem = (token, dados, versao, buscar) => pedir({ acao: 'salvar', token, dados, versao }, buscar);

/** A cozinha da pessoa guardada neste navegador ({ dados, versao, quando }) ou null. */
export function cozinhaLocal(g = guarda()) {
  try {
    const x = JSON.parse(g.ler(CHAVES.cozinha) ?? 'null');
    return x && typeof x === 'object' && x.dados && typeof x.dados === 'object' ? x : null;
  } catch { return null; }
}
// 21/12 (auditoria): a cópia sabe de quem é (o começo do código de acesso; sem acesso, null = a conta grátis). Assim o link de
// outra conta, aberto neste navegador, não leva a cozinha daqui. A cópia de antes deste conserto (sem dono) conta como a grátis.
const donoDe = (token) => (tokenValido(token) ? token.slice(0, 16) : null);
export const guardarCozinhaLocal = (dados, versao, g = guarda(), dono = null) => g.por(CHAVES.cozinha, JSON.stringify({ dados, versao: versao ?? 0, quando: Date.now(), dono: donoDe(dono) }));
/** A cópia deste navegador, se for da conta `token` (null: a da conta grátis). */
export function cozinhaLocalDe(token, g = guarda()) {
  const l = cozinhaLocal(g);
  return l && (l.dono ?? null) === donoDe(token) ? l : null;
}

/** 21/12: a cozinha sem nada dentro (nem insumo, nem receita, nem produto). */
export const cozinhaVazia = (d) => !['despensa', 'receitas', 'bases', 'cardapio', 'adicionais'].some((k) => Array.isArray(d?.[k]) && d[k].length > 0);

/**
 * 21/12 (auditoria): qual cozinha abre com o acesso, entre a da nuvem (`nuvem`: a resposta do carregar) e a cópia deste navegador.
 * - a cópia só vale para a conta dela; a grátis (sem dono) só entra numa conta ainda vazia (o grátis virando pago)
 * - fica a cópia daqui quando ela tem conteúdo e a nuvem está vazia, ou quando ela é a mais nova (salvou sem internet)
 * - uma cozinha vazia nunca apaga uma com conteúdo
 * Devolve { dados, daqui }: daqui = true quando fica a cópia deste navegador (ela sobe para a nuvem, se for diferente).
 */
export function cozinhaAoAbrir(token, nuvem, g = guarda()) {
  const daNuvem = nuvem?.dados ?? null;
  const local = cozinhaLocalDe(token, g) ?? (cozinhaVazia(daNuvem) ? cozinhaLocalDe(null, g) : null);
  // 21/12 (conferência): na mesma versão da nuvem, a cópia daqui partiu dela, então é a mais nova (mudou sem internet), seja qual
  // for o relógio do aparelho (atrasado, ele perdia para a nuvem). O horário só decide quando a daqui está numa versão maior
  const vLocal = local?.versao ?? 0;
  const vNuvem = nuvem?.versao ?? 0;
  const maisNova = local && (vLocal === vNuvem || (vLocal > vNuvem && local.quando > (Date.parse(nuvem?.atualizado_em ?? 0) || 0)));
  if (local && !cozinhaVazia(local.dados) && (cozinhaVazia(daNuvem) || maisNova)) return { dados: local.dados, daqui: true };
  return { dados: daNuvem, daqui: false };
}

// 21/12 (auditoria): as fichas do plano ficam guardadas (de cada conta): se a função não responder, quem tem 18 continua com 18
export const guardarFichas = (n, token, g = guarda()) => (Number.isInteger(n) && n > 0 && tokenValido(token) ? g.por(CHAVES.fichas, JSON.stringify({ dono: donoDe(token), fichas: n })) : false);
export function fichasGuardadas(token, g = guarda()) {
  try {
    const x = JSON.parse(g.ler(CHAVES.fichas) ?? 'null');
    return x && x.dono === donoDe(token) && tokenValido(token) && Number.isInteger(x.fichas) && x.fichas > 0 ? x.fichas : null;
  } catch { return null; }
}

/**
 * 21/12 (auditoria): a cozinha que se salva, sem a simulação. "E se o preço mudar?" e "e se aproveitar mais?" mexem no insumo
 * na tela; o que vai para a nuvem e para o navegador leva o preço e o aproveitamento de hoje (a tela diz: "o preço não muda").
 * `simula` e `simulaAprov`: id → { hoje } (o valor de antes da faixa; hoje undefined = o campo não existia). Devolve uma cópia.
 */
export function semSimulacao(dados, simula = new Map(), simulaAprov = new Map()) {
  const d = JSON.parse(JSON.stringify(dados));
  const voltar = (mapa, campo) => {
    for (const [id, s] of mapa) {
      const i = Array.isArray(d?.despensa) ? d.despensa.find((x) => x.id === id) : null;
      if (!i) continue;
      if (s.hoje === undefined) delete i[campo]; else i[campo] = s.hoje;
    }
  };
  voltar(simula, 'preco_pacote');
  voltar(simulaAprov, 'aproveitamento');
  return d;
}

/** As fichas que a cozinha usa: cada produto do cardápio é uma ficha. */
export const fichasUsadas = (dados) => (Array.isArray(dados?.cardapio) ? dados.cardapio.length : 0);
export const limiteDeFichas = (acesso) => (acesso && Number.isFinite(acesso.fichas) ? acesso.fichas : FICHAS_GRATIS);

/**
 * Grava sem travar a tela: espera a pessoa parar de digitar (ms) e manda a última versão.
 * `gravar(dados)` devolve uma promessa; `aoMudar(estado)` recebe 'salvando', 'salvo', 'so-aqui' ou 'erro'.
 */
export function criarSalvador({ gravar, aoMudar = () => {}, ms = 1500, relogio = globalThis }) {
  let tempo = null;
  let pendente = null;
  let rodando = false;
  // 21/12 (auditoria): o texto do que já está salvo (ou na fila). Igual a ele não salva: trocar de passo numa tela parada não
  // grava a cozinha velha por cima da do outro aparelho. O que não salvou (erro) volta a valer: a próxima vez tenta de novo
  let base = null;
  async function rodar() {
    if (rodando || !pendente) return;
    rodando = true;
    const dados = pendente;
    pendente = null;
    aoMudar('salvando');
    let q;
    try { q = await gravar(dados); } catch { q = 'erro'; }
    if (q === 'erro' && base === JSON.stringify(dados)) base = null;
    aoMudar(q);
    rodando = false;
    if (pendente) rodar();
  }
  return {
    agendar(dados) {
      const texto = JSON.stringify(dados);
      if (texto === base) return;
      base = texto;
      pendente = dados;
      relogio.clearTimeout(tempo);
      tempo = relogio.setTimeout(rodar, ms);
    },
    agora() { relogio.clearTimeout(tempo); return rodar(); },
    /** 21/12: esta cozinha já está salva (a que abriu, ou a que veio do outro aparelho); null = a próxima sempre salva. */
    jaSalvo(dados) {
      base = dados == null ? null : JSON.stringify(dados);
      pendente = null;
      relogio.clearTimeout(tempo);
    },
  };
}

/**
 * 21/12 (auditoria): o salvar na nuvem da cozinha de quem comprou (o "gravar" da ferramenta). Muda `conta` ({ token, versao,
 * semRede, fichas }).
 * - abriu sem resposta da função (semRede): confere de novo; se a rede voltou, segue e sobe a cozinha
 * - outra tela salvou depois que esta abriu (a versão mudou): pergunta qual fica; nunca grava por cima sem perguntar
 * Devolve 'salvo' ou 'erro', ou { daLa, versao } quando a pessoa fica com a cozinha do outro aparelho (nada se grava).
 */
export async function salvarCozinha(conta, dados, { perguntar = () => false, buscar } = {}) {
  if (conta.semRede) {
    const c = await carregar(conta.token, buscar);
    if (!c.ok) return 'erro';
    conta.semRede = false;
    if (Number.isInteger(c.fichas)) conta.fichas = c.fichas;
  }
  let r = await salvarNaNuvem(conta.token, dados, conta.versao, buscar);
  if (!r.ok && r.porque === 'versao') {
    const c = await carregar(conta.token, buscar);
    if (!c.ok) return 'erro';
    if (c.dados && perguntar()) return { daLa: c.dados, versao: c.versao ?? 0 };
    conta.versao = c.versao ?? 0;
    r = await salvarNaNuvem(conta.token, dados, conta.versao, buscar);
  }
  if (!r.ok) return 'erro';
  conta.versao = r.versao;
  return 'salvo';
}

// O GUIA DA 1ª VEZ: em cada passo, um balão curto diz o que fazer ali. Some no "Entendi" ou quando a pessoa faz a 1ª coisa,
// e não volta mais neste navegador. "Pôr um de exemplo" já põe um item na cozinha dela (marcado "exemplo").
export const GUIAS = {
  despensa: { titulo: 'Comece pela despensa', texto: 'Aqui entra tudo o que você compra: o nome, o pacote (1 kg, 900 ml) e quanto você paga nele. É daqui que sai o custo de cada ficha.', botao: 'Pôr um ingrediente de exemplo', acao: 'mais-insumo' },
  receitas: { titulo: 'O que você prepara antes', texto: 'O molho, a massa, o tempero da casa. Diga quanto rende e o que vai nela; depois ela entra nos produtos como um ingrediente só.', botao: 'Criar uma receita', acao: 'mais-receita' },
  cardapio: { titulo: 'O que você vende', texto: 'Cada produto do cardápio vira uma ficha técnica: o que vai nele, a embalagem e o preço no balcão e no app.', botao: 'Criar o 1º produto', acao: 'mais-produto' },
  meio: { titulo: 'O meio a meio', texto: 'Para pizza: escolha 2 sabores e veja quanto sobra cobrando pelo mais caro ou pela média.', botao: null, acao: null },
  compras: { titulo: 'A lista de compras', texto: 'Diga quantos de cada produto você vai fazer na semana. A ferramenta tira o que já tem no estoque e diz o que comprar.', botao: null, acao: null },
  loja: { titulo: 'As contas da loja', texto: 'Aluguel, luz, gás, funcionários e quanto você vende por mês. Isso entra no preço certo de todas as fichas.', botao: 'Pôr uma conta', acao: 'mais-conta' },
};
export const guiaVisto = (passo, g = guarda()) => g.ler(CHAVES.guia + passo) === '1';
export const marcarGuia = (passo, g = guarda()) => g.por(CHAVES.guia + passo, '1');
