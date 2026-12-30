// A VIRADA 2026/2027 (30/12, o Andrews): só há ingredientes para 4 tábuas G. Até 01/01/2027 às 15h o cardápio vende
// só a G, só para 31/12 e 01/01, sem trocas e sem extras (só o cartão). Depois volta ao normal sozinho.
// VENDEU AS 4? Troque o ESGOTADO para true e suba só este arquivo.
export const ESGOTADO = false;

const COMECA = Date.parse('2026-12-30T12:00:00-03:00');
const VOLTA = Date.parse('2027-01-01T15:00:00-03:00');
// cada dia aceita pedido ANTES desta hora, no relógio de Brasília ('AAAA-MM-DDTHH')
const DIAS = { '2026-12-31': '2026-12-31T12', '2027-01-01': '2027-01-01T00' };

/** O cardápio que vale neste instante: o completo, ou o da virada. */
export function tabuaDeAgora(completa, agora = new Date(), esgotado = ESGOTADO) {
  if (agora.getTime() < COMECA || agora.getTime() >= VOLTA) return completa;
  const semTroca = (g) => ({ ...g, itens: g.itens.map((it) => ({ ...it, trocas: [] })) });
  return {
    ...completa,
    so_os_dias: esgotado ? {} : DIAS,
    volta_texto: 'O cardápio completo volta em 01/01 às 15h.',
    padrao: 'g',
    tamanhos: completa.tamanhos.map((t) => (t.id === 'g' ? { ...t, grupos: t.grupos.map(semTroca) } : { ...t, esgotada: true })),
    adicionais: completa.adicionais.filter((a) => a.texto),
  };
}
