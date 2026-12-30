// As datas do cardápio do Bocalli (21/12/2026, auditoria): os limites (48 horas), as festas e o prazo de cada festa.
// Puro: não guarda relógio nem mexe na página. Quem chama passa a hora de agora, a cada vez (a aba pode ficar
// aberta de um dia para o outro). O prazo de cada festa vem do dados.js (pedir_ate), que o precos.py gera.
const doisDig = (n) => String(n).padStart(2, '0');
const isoLocal = (d) => `${d.getFullYear()}-${doisDig(d.getMonth() + 1)}-${doisDig(d.getDate())}`;
const somarDias = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
const diaMes = (iso) => { const [, m, d] = iso.split('-'); return `${d}/${m}`; };

/** A hora de agora em Maringá, qualquer que seja o fuso do celular (21/12, auditoria: o prazo e as 48 horas valem no
 *  horário de Brasília; um celular no fuso do Acre ainda pedia o Natal depois do prazo, e um em Lisboa perdia 3 horas).
 *  Devolve um Date que, lido no relógio do aparelho (dia, mês, ano e hora), mostra a hora de Brasília: é assim que as
 *  contas daqui leem o "hoje". Brasília é UTC-3, sem horário de verão desde 2019 (se ele voltar, o 180 precisa mudar). */
export const horaDeMaringa = (agora = new Date()) => new Date(agora.getTime() + (agora.getTimezoneOffset() - 180) * 60000);

/** 30/12: quando o cardápio vende só alguns dias (virada.js), os que ainda estão abertos, em ordem. */
export function diasAbertos(tabua, hoje = horaDeMaringa()) {
  const agora = `${isoLocal(hoje)}T${doisDig(hoje.getHours())}`;
  return Object.entries(tabua.so_os_dias).filter(([, ate]) => agora < ate).map(([iso]) => iso).sort();
}

/** O primeiro e o último dia que dá para pedir, a partir de hoje (no relógio de Brasília). */
export function limitesDaData(tabua, hoje = horaDeMaringa()) {
  if (tabua.so_os_dias) {
    const abertos = diasAbertos(tabua, hoje);
    return { min: abertos[0] || '', max: abertos.at(-1) || '' };
  }
  return { min: isoLocal(somarDias(hoje, tabua.antecedencia_dias)), max: isoLocal(somarDias(hoje, tabua.dias_a_frente)) };
}

/** O último dia de pedido para a festa do dia iso ('AAAA-MM-DD'), ou null se o dia não tem prazo próprio.
 *  O prazo do 01/01 é 29/12 do ano anterior. */
export function prazoDaFesta(tabua, iso) {
  const md = iso.slice(5);
  const ate = (tabua.pedir_ate || {})[md];
  if (!ate) return null;
  const ano = Number(iso.slice(0, 4));
  return `${ate <= md ? ano : ano - 1}-${ate}`;
}

/** Se os pedidos para o dia iso já fecharam (o último dia de pedido vale inteiro, até 23h59). */
export function prazoFechado(tabua, iso, hoje = horaDeMaringa()) {
  const prazo = prazoDaFesta(tabua, iso);
  return prazo !== null && isoLocal(hoje) > prazo;
}

/** O primeiro dia que dá para pedir: com 48 horas e fora das festas que já fecharam (ou null). */
export function primeiroDiaLivre(tabua, hoje = horaDeMaringa()) {
  if (tabua.so_os_dias) return diasAbertos(tabua, hoje)[0] || null;
  const { min, max } = limitesDaData(tabua, hoje);
  const [a, m, d] = min.split('-').map(Number);
  for (let dia = new Date(a, m - 1, d); isoLocal(dia) <= max; dia = somarDias(dia, 1)) {
    if (!prazoFechado(tabua, isoLocal(dia), hoje)) return isoLocal(dia);
  }
  return null;
}

/** O dia escolhido vale? { ok: true } ou { ok: false, motivo } com a frase para a pessoa. */
export function conferirDia(tabua, iso, hoje = horaDeMaringa()) {
  if (tabua.so_os_dias) {
    const abertos = diasAbertos(tabua, hoje);
    if (abertos.includes(iso)) return { ok: true };
    const agora = abertos.length ? `Agora só dá para pedir para ${abertos.map(diaMes).join(' ou ')}.` : 'Esgotado para 31/12 e 01/01.';
    return { ok: false, motivo: `${agora} ${tabua.volta_texto}` };
  }
  const { min, max } = limitesDaData(tabua, hoje);
  const livre = primeiroDiaLivre(tabua, hoje);
  const proximo = livre ? ` O primeiro dia livre é ${diaMes(livre)}.` : '';
  if (iso > max) return { ok: false, motivo: 'Esse dia ainda está longe: chama no WhatsApp que a gente vê.' };
  if (iso < min) return { ok: false, motivo: livre ? `Precisamos de 48 horas: o primeiro dia livre é ${diaMes(livre)}.` : 'Precisamos de 48 horas.' };
  if (prazoFechado(tabua, iso, hoje)) {
    const festa = (tabua.datas_especiais[iso.slice(5)] || '').split(' · ')[0] || 'esse dia';
    return { ok: false, motivo: `Os pedidos para o ${festa} fecharam em ${diaMes(prazoDaFesta(tabua, iso))}.${proximo}` };
  }
  return { ok: true };
}

/** As datas de festa que ainda dá para pedir (a próxima de cada uma, dentro dos limites e do prazo), em ordem. */
export function datasDeFesta(tabua, hoje = horaDeMaringa()) {
  if (tabua.so_os_dias) return diasAbertos(tabua, hoje).map((iso) => ({ iso, rotulo: tabua.datas_especiais[iso.slice(5)] }));
  const { min, max } = limitesDaData(tabua, hoje);
  return Object.entries(tabua.datas_especiais).map(([md, rotulo]) => {
    let iso = `${hoje.getFullYear()}-${md}`;
    if (iso < min) iso = `${hoje.getFullYear() + 1}-${md}`;
    return { iso, rotulo };
  }).filter((d) => d.iso >= min && d.iso <= max && !prazoFechado(tabua, d.iso, hoje))
    .sort((a, b) => a.iso.localeCompare(b.iso));
}
