export const MOD = 'loja-premium';
/** Caminho de um arquivo do módulo (no teste de desenvolvimento aponta para outra origem). */
export const path = (p) => `${globalThis.LOJA_PREMIUM_BASE ?? `modules/${MOD}/`}${p}`;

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
