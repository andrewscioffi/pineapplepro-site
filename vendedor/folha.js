// A folha do vendedor na tela (só monta o texto; quem busca é o vendedor.js).
const limpo = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reais = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dia = (d) => String(d).split('-').reverse().join('/');
const mes = (d) => `${String(d).slice(5, 7)}/${String(d).slice(0, 4)}`;
const SITUACAO = { pago: 'pago', a_pagar: 'a receber', garantido: 'garantido' };

export function folhaEmHtml(f) {
  const total = (rotulo, v) => `<div class="total"><small>${rotulo}</small><strong>${reais(v)}</strong></div>`;
  const meses = [...new Set(f.parcelas.map((p) => p.mes))].sort().reverse();
  const bloco = (m) => {
    const doMes = f.parcelas.filter((p) => p.mes === m);
    return `<section class="mes"><h2>${mes(m)}<span>${reais(doMes.reduce((s, p) => s + Number(p.valor), 0))}</span></h2>
      <p class="vence">pagamento até ${dia(doMes[0].vence)}</p>
      <ul>${doMes.map((p) => `<li><div><strong>${limpo(p.casa)}</strong><small>${limpo(p.servico)} · ${Number(p.percentual)}%</small></div>
        <div class="direita"><strong>${reais(p.valor)}</strong><small class="${limpo(p.situacao)}">${SITUACAO[p.situacao] ?? ''}</small></div></li>`).join('')}</ul></section>`;
  };
  return `<h1>Oi, ${limpo(f.nome)}.</h1>
    <p class="dobro">1º mês em dobro para contrato assinado até <strong>${dia(f.dobro_ate)}</strong></p>
    <div class="totais">${total('Este mês', f.resumo.este_mes)}${total('A receber', f.resumo.a_receber)}${total('Garantido', f.resumo.garantido)}${total('Já pago', f.resumo.pago)}</div>
    ${meses.map(bloco).join('') || '<p class="vazio">Seu primeiro cliente aparece aqui depois do contrato assinado.</p>'}`;
}
