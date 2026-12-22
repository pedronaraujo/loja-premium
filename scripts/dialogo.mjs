import { sistema } from './sistemas/index.mjs';
import { variaveisTema } from './temas.mjs';

/** Diálogo com o tema da loja. Mesmas opções do DialogV2.wait. */
export function dialogo(loja, opcoes) {
    const vars = loja && sistema() ? variaveisTema(loja, sistema().estilo) : null;
    const classes = ['lp-dlg', ...(vars ? [`lp-estilo-${sistema().estilo}`, 'lp-dlg-tema', ...(vars.classes ?? '').split(' ').filter(Boolean)] : [])];
    return foundry.applications.api.DialogV2.wait({
        rejectClose: false,
        ...opcoes,
        classes: [...classes, ...(opcoes.classes ?? [])],
        position: { width: 460, ...(opcoes.position ?? {}) },
        render: (ev, d) => {
            for (const [k, v] of Object.entries(vars ?? {})) if (k.startsWith('--')) d.element.style.setProperty(k, v);
            opcoes.render?.(ev, d);
        }
    });
}

/** Pergunta de sim ou não com o tema da loja. Devolve true só no sim. */
export async function confirmar(loja, { titulo, texto, sim = 'Confirmar', nao = 'Cancelar', icone = 'fa-solid fa-check', perigo = false }) {
    const r = await dialogo(loja, {
        window: { title: titulo }, content: `<div class="lp-dialogo">${texto}</div>`,
        buttons: [
            { action: 'sim', label: sim, icon: icone, default: true, class: perigo ? 'lp-perigo' : '', callback: () => true },
            { action: 'nao', label: nao, callback: () => false }
        ]
    });
    return r === true;
}
