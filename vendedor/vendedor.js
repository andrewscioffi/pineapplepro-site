// O painel do vendedor: o fim do link pessoal (depois do #) vai para a função `vendedor`, que devolve a folha dele.
// Nada para digitar e nada guardado no aparelho. O que vem depois do # não vai para o servidor do site.
import { folhaEmHtml } from './folha.js';

const FUNCAO = 'https://foijkkdofcdzgohrixqm.supabase.co/functions/v1/vendedor';
const folha = document.getElementById('folha');
const aviso = document.getElementById('aviso');

async function abrir() {
  folha.innerHTML = '';
  const chave = location.hash.slice(1);
  if (!chave) {
    aviso.textContent = 'Abra pelo link que a Pineapple mandou no seu WhatsApp.';
    return;
  }
  aviso.textContent = 'Abrindo…';
  try {
    const r = await fetch(FUNCAO, { method: 'POST', body: JSON.stringify({ chave }) });
    if (r.status === 404) {
      aviso.textContent = 'Esse link não vale mais. Peça um novo à Pineapple.';
      return;
    }
    if (!r.ok) throw new Error();
    folha.innerHTML = folhaEmHtml((await r.json()).folha);
    aviso.textContent = '';
  } catch {
    aviso.textContent = 'Não consegui abrir agora. Tente de novo em 1 minuto.';
  }
}

window.addEventListener('hashchange', abrir);
abrir();
