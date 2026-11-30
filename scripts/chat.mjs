import { obterLoja } from './loja.mjs';
import { sistema } from './sistemas/index.mjs';
import { variaveisTema, estiloInline } from './temas.mjs';

/** Sorteia uma fala ativa do tipo pedido. */
export function falaDoLojista(loja, tipo) {
    const lista = (loja.lojista?.falas?.[tipo] ?? []).filter((f) => f.ativa && f.texto?.trim());
    if (!lista.length) return '';
    return lista[Math.floor(Math.random() * lista.length)].texto;
}

const esc = (t) => foundry.utils.escapeHTML?.(String(t ?? '')) ?? String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * Cartão no chat em nome do lojista, com o visual da loja.
 * @param {object} opts { tipo, titulo, linhas:[{img,nome,valor}], total, rodape, sussurro:[userIds] }
 */
export async function cartaoLojista(lojaOuId, { tipo = 'compra', titulo = '', linhas = [], total = null, rodape = '', sussurro = null, fala = null } = {}) {
    const loja = typeof lojaOuId === 'string' ? obterLoja(lojaOuId) : lojaOuId;
    if (!loja) return;
    const s = sistema();
    const vars = variaveisTema(loja, s.estilo);
    const texto = fala ?? falaDoLojista(loja, tipo);
    const itens = linhas.map((l) => `<li>${l.img ? `<img src="${esc(l.img)}" alt="">` : ''}<span>${esc(l.nome)}</span><b>${esc(l.valor ?? '')}</b></li>`).join('');
    const content = `
<div class="lp-chat lp-estilo-${s.estilo} ${vars.classes ?? ''}" style="${estiloInline(vars)}">
  <header>${loja.lojista.retrato ? `<img class="lp-chat-retrato" src="${esc(loja.lojista.retrato)}" alt="">` : ''}<div><strong>${esc(loja.lojista.nome)}</strong><small>${esc(loja.nome)}</small></div></header>
  ${texto ? `<p class="lp-chat-fala">“${esc(texto)}”</p>` : ''}
  ${titulo ? `<h4>${esc(titulo)}</h4>` : ''}
  ${itens ? `<ul>${itens}</ul>` : ''}
  ${total != null ? `<div class="lp-chat-total"><span>Total</span><b>${esc(total)}</b></div>` : ''}
  ${rodape ? `<footer>${esc(rodape)}</footer>` : ''}
</div>`;
    const data = {
        content,
        speaker: { alias: loja.lojista.nome || loja.nome },
        flags: { 'loja-premium': { lojaId: loja.id, tipo } }
    };
    if (sussurro) data.whisper = sussurro;
    return ChatMessage.create(data);
}
