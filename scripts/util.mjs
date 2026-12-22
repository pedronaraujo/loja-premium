export const MOD = 'loja-premium';
export const path = (p) => `modules/${MOD}/${p}`;

/** Gera um id de 16 caracteres. */
export const novoId = () => foundry.utils.randomID(16);

/** Sorteio com peso maior no meio da faixa (média de dois dados). */
export function sorteioCentral(min, max) {
    const t = (Math.random() + Math.random()) / 2;
    return min + (max - min) * t;
}

export const sortearInt = (min, max) => Math.floor(min + Math.random() * (max - min + 1));

export function embaralhar(lista) {
    const a = [...lista];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

export const limitar = (v, min, max) => Math.min(max, Math.max(min, v));

export const textoPuro = (html) => String(html ?? '').replace(/<[^>]+>/g, ' ').replace(/@\w+\[[^\]]*\]\{([^}]*)\}/g, '$1').replace(/\s+/g, ' ').trim();

export function aviso(msg, tipo = 'info') {
    ui.notifications?.[tipo]?.(msg);
}

/** Personagem do usuário (o atribuído na configuração do usuário, ou o primeiro que ele controla). */
export function personagemDoUsuario(user = game.user) {
    if (user.character) return user.character;
    return game.actors.find((a) => a.isOwner && a.hasPlayerOwner && ['character', 'player'].includes(a.type)) ?? null;
}

/** Personagens jogadores do mundo. */
export function personagensJogadores() {
    return game.actors.filter((a) => a.hasPlayerOwner && ['character', 'player'].includes(a.type));
}

export function debounce(fn, ms = 120) {
    let t;
    return (...args) => {
        clearTimeout(t);
        t = setTimeout(() => fn(...args), ms);
    };
}

export const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));

export const comSinal = (n) => `${n > 0 ? '+' : ''}${n}`;

/* ------------------------------------------------------------------ */
/*  Preferências de quem usa (só neste navegador)                      */
/* ------------------------------------------------------------------ */

export function preferencia(chave, padrao) {
    return (game.settings.get(MOD, 'preferencias') ?? {})[chave] ?? padrao;
}

export function guardarPreferencia(chave, valor) {
    return game.settings.set(MOD, 'preferencias', { ...(game.settings.get(MOD, 'preferencias') ?? {}), [chave]: valor });
}

/* ------------------------------------------------------------------ */
/*  Foco: tudo salva na hora e redesenha a janela; quem está digitando */
/*  não pode perder o campo, o cursor nem o que escreveu.              */
/* ------------------------------------------------------------------ */

function seletorDoCampo(el) {
    if (el.id) return `#${CSS.escape(el.id)}`;
    let s = el.tagName.toLowerCase();
    let tem = false;
    for (const a of el.attributes) {
        if (a.name !== 'name' && a.name !== 'type' && !(a.name.startsWith('data-') && !['data-tooltip', 'data-lp-ficha'].includes(a.name))) continue;
        s += `[${a.name}="${CSS.escape(a.value)}"]`;
        if (a.name !== 'type') tem = true;
    }
    if (['checkbox', 'radio'].includes(el.type)) s += `[value="${CSS.escape(el.value)}"]`;
    return tem ? s : null;
}

export const ManterFoco = (Base) => class extends Base {
    _replaceHTML(resultado, conteudo, opcoes) {
        const el = document.activeElement;
        const dentro = el && conteudo.contains(el) ? el : null;
        const seletor = dentro ? seletorDoCampo(dentro) : null;
        const digitando = dentro?.matches('input[type=text], input[type=search], input[type=number], textarea') ?? false;
        const antes = digitando ? { valor: dentro.value, original: dentro.defaultValue, ini: dentro.selectionStart, fim: dentro.selectionEnd } : null;
        super._replaceHTML(resultado, conteudo, opcoes);
        if (!seletor) return;
        const novo = conteudo.querySelector(seletor);
        if (!novo) return;
        novo.focus({ preventScroll: true });
        if (!antes) return;
        if (antes.valor !== antes.original) novo.value = antes.valor;
        if (antes.ini != null) try { novo.setSelectionRange(antes.ini, antes.fim); } catch { /* campos numéricos não têm cursor */ }
    }
};
