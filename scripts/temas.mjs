/**
 * Temas: cada tema é um conjunto de peças (fontes, paleta, textura, contorno, cantos, traço).
 * O seletor mistura peças de temas diferentes; o sorteio escolhe uma de cada.
 */

const F = {
    rustico: "'Alegreya SC', serif", arcano: "'Cormorant SC', serif", nobre: "'Cinzel', serif", sombrio: "'Pirata One', serif",
    natural: "'Fraunces', serif", luxuoso: "'Bodoni Moda', serif", periferia: "'Caveat Brush', cursive", clandestino: "'IM Fell English SC', serif",
    pergaminho: "'Alegreya SC', serif"
};
const FT = {
    alegreya: "'Alegreya', serif", cormorant: "'Cormorant Garamond', serif", garamond: "'EB Garamond', serif", spectral: "'Spectral', serif",
    sans: "'Alegreya Sans', sans-serif", jost: "'Jost', sans-serif", fell: "'IM Fell English', serif"
};

export const FONTES_TITULO = [
    ['rustico', 'Rústico'], ['arcano', 'Arcano'], ['nobre', 'Nobre'], ['sombrio', 'Sombrio'],
    ['natural', 'Natural'], ['luxuoso', 'Luxuoso'], ['periferia', 'Periferia'], ['clandestino', 'Clandestino']
].map(([id, nome]) => ({ id, nome, valor: F[id] }));

export const FONTES_TEXTO = [
    ['alegreya', 'Alegreya'], ['cormorant', 'Cormorant'], ['garamond', 'EB Garamond'], ['spectral', 'Spectral'],
    ['sans', 'Alegreya Sans'], ['jost', 'Jost'], ['fell', 'IM Fell']
].map(([id, nome]) => ({ id, nome, valor: FT[id] }));

export const TEXTURAS = [
    { id: 'lisa', nome: 'Lisa', valor: 'none' },
    { id: 'tabuas', nome: 'Tábuas', valor: 'repeating-linear-gradient(90deg, rgba(0,0,0,.2) 0 2px, transparent 2px 118px), repeating-linear-gradient(0deg, rgba(255,255,255,.025) 0 1px, transparent 1px 7px)' },
    { id: 'estrelas', nome: 'Estrelas', valor: 'radial-gradient(circle, rgba(143,214,255,.16) 0 1px, transparent 1.6px) 0 0/37px 37px, radial-gradient(circle, rgba(200,180,255,.12) 0 1px, transparent 1.6px) 11px 19px/53px 53px' },
    { id: 'trelica', nome: 'Treliça', valor: 'repeating-linear-gradient(45deg, rgba(201,162,74,.08) 0 1px, transparent 1px 22px), repeating-linear-gradient(-45deg, rgba(201,162,74,.08) 0 1px, transparent 1px 22px)' },
    { id: 'nevoa', nome: 'Névoa', valor: 'radial-gradient(ellipse at 50% 35%, rgba(255,255,255,.06), transparent 75%)' },
    { id: 'folhas', nome: 'Folhas', valor: 'radial-gradient(ellipse at 10% 0%, rgba(200,215,106,.12), transparent 50%), repeating-linear-gradient(115deg, rgba(255,255,255,.022) 0 2px, transparent 2px 18px)' },
    { id: 'linhas', nome: 'Linhas finas', valor: 'repeating-linear-gradient(90deg, rgba(128,120,100,.08) 0 1px, transparent 1px 64px)' },
    { id: 'remendos', nome: 'Remendos', valor: 'repeating-linear-gradient(90deg, rgba(0,0,0,.28) 0 3px, transparent 3px 92px, rgba(79,143,139,.10) 92px 178px, transparent 178px 262px, rgba(224,138,60,.06) 262px 330px)' },
    { id: 'fumaca', nome: 'Fumaça', valor: 'radial-gradient(ellipse at 82% 8%, rgba(240,160,60,.18), transparent 45%), radial-gradient(ellipse at 8% 92%, rgba(255,255,255,.045), transparent 50%)' }
];

export const CONTORNOS = [
    { id: 'simples', nome: 'Simples', valor: '1px solid' },
    { id: 'duplo', nome: 'Duplo', valor: '3px double' },
    { id: 'tracejado', nome: 'Tracejado', valor: '2px dashed' },
    { id: 'pontilhado', nome: 'Pontilhado', valor: '2px dotted' }
];
export const CANTOS = [{ id: 'retos', nome: 'Retos', valor: 0 }, { id: 'suaves', nome: 'Suaves', valor: 6 }, { id: 'redondos', nome: 'Redondos', valor: 14 }];
export const TRACOS = [{ id: 'fino', nome: 'Fino', valor: 1.3 }, { id: 'medio', nome: 'Médio', valor: 1.7 }, { id: 'grosso', nome: 'Grosso', valor: 2.3 }];

/* ----------------------------- Daggerheart ----------------------------- */

export const PALETAS_DH = {
    rustico: { nome: 'Rústico', bg: '#24180f', panel: '#3a281a', panel2: '#4a3422', line: '#8a6a3e', text: '#f1e4c8', dim: '#c9b48f', accent: '#e0aa45', onAccent: '#2a1a0c', skyA: '#5a3b22', skyB: '#3a2614' },
    arcano: { nome: 'Arcano', bg: '#131027', panel: '#1f1a3c', panel2: '#2a2350', line: '#5c50aa', text: '#eeeaff', dim: '#b7afe2', accent: '#8fd6ff', onAccent: '#0e1430', skyA: '#2a2160', skyB: '#1a1540' },
    nobre: { nome: 'Nobre', bg: '#240b11', panel: '#3c141c', panel2: '#4d1a24', line: '#c9a24a', text: '#f8ebd2', dim: '#dcc49a', accent: '#e8c45e', onAccent: '#2a0a10', skyA: '#5a1a26', skyB: '#3a1018' },
    sombrio: { nome: 'Sombrio', bg: '#0f0e0d', panel: '#1b1918', panel2: '#252220', line: '#4d4643', text: '#e6dfd4', dim: '#aaa195', accent: '#d8605a', onAccent: '#140808', tinta: '#ee8a80', skyA: '#2a2422', skyB: '#171413' },
    natural: { nome: 'Natural', bg: '#12261b', panel: '#1e3628', panel2: '#294532', line: '#6d925b', text: '#eff4e4', dim: '#bccda8', accent: '#cddc72', onAccent: '#14240f', skyA: '#3b5a3a', skyB: '#22402a' },
    luxuoso: { nome: 'Luxuoso', bg: '#f3ece0', panel: '#fffaf2', panel2: '#ece2cf', line: '#2a2620', text: '#1d1b18', dim: '#5c554a', accent: '#806214', onAccent: '#fffaf2', skyA: '#d9ccb4', skyB: '#b9a888', claro: true },
    periferia: { nome: 'Periferia', bg: '#272b28', panel: '#353b36', panel2: '#414842', line: '#82927f', text: '#f4eee2', dim: '#d3ccbc', accent: '#e8914a', onAccent: '#231509', tinta: '#f5ad72', skyA: '#56605a', skyB: '#3b433e' },
    clandestino: { nome: 'Clandestino', bg: '#110e0b', panel: '#1e1914', panel2: '#2a231b', line: '#5e4a33', text: '#ecdfc7', dim: '#ad9c80', accent: '#f2a541', onAccent: '#1e1206', skyA: '#2c2219', skyB: '#1a140e' }
};

export const TEMAS_DH = {
    rustico: { nome: 'Rústico', fonteTitulo: 'rustico', fonteTexto: 'alegreya', paleta: 'rustico', textura: 'tabuas', contorno: 'simples', cantos: 'suaves', traco: 'medio' },
    arcano: { nome: 'Arcano', fonteTitulo: 'arcano', fonteTexto: 'cormorant', paleta: 'arcano', textura: 'estrelas', contorno: 'simples', cantos: 'redondos', traco: 'fino' },
    nobre: { nome: 'Nobre', fonteTitulo: 'nobre', fonteTexto: 'garamond', paleta: 'nobre', textura: 'trelica', contorno: 'duplo', cantos: 'retos', traco: 'medio' },
    sombrio: { nome: 'Sombrio', fonteTitulo: 'sombrio', fonteTexto: 'spectral', paleta: 'sombrio', textura: 'nevoa', contorno: 'simples', cantos: 'retos', traco: 'grosso' },
    natural: { nome: 'Natural', fonteTitulo: 'natural', fonteTexto: 'sans', paleta: 'natural', textura: 'folhas', contorno: 'simples', cantos: 'redondos', traco: 'medio' },
    luxuoso: { nome: 'Luxuoso', fonteTitulo: 'luxuoso', fonteTexto: 'jost', paleta: 'luxuoso', textura: 'linhas', contorno: 'simples', cantos: 'retos', traco: 'fino' },
    periferia: { nome: 'Periferia urbana', fonteTitulo: 'periferia', fonteTexto: 'sans', paleta: 'periferia', textura: 'remendos', contorno: 'tracejado', cantos: 'suaves', traco: 'grosso' },
    clandestino: { nome: 'Mercado clandestino', fonteTitulo: 'clandestino', fonteTexto: 'fell', paleta: 'clandestino', textura: 'fumaca', contorno: 'tracejado', cantos: 'suaves', traco: 'medio' }
};

/* ----------------------------- Land of Eem ----------------------------- */

const EEM_BASE = { yellow: '#F2C14E', brown: '#B0701E', head: '#7A5A26', bannerInk: '#3B2412' };
export const PALETAS_EEM = {
    pergaminho: { nome: 'Pergaminho', bg: '#FEF1D7', paper: '#FFF8E8', paper2: '#FBF1DA', ink: '#3B2412', ink2: '#6B4A26', gold: '#C9962E', goldLight: '#E6C98A', goldDark: '#8A6424', bege: '#F1E3C2', sky: '#F8E7C0', hill: '#E9D29B', frame: '#F8ECD0', frame2: '#D9B66A' },
    rustico: { nome: 'Rústico', bg: '#F1DFBF', paper: '#FAEED6', paper2: '#F0DDBA', ink: '#3A2414', ink2: '#6A4426', gold: '#9A6B34', goldLight: '#D7B582', goldDark: '#6E4620', bege: '#E8D1A8', sky: '#E9CFA0', hill: '#C99E66', frame: '#F3E3C4', frame2: '#B58A52', brown: '#8A4E1E', head: '#6A4426' },
    arcano: { nome: 'Arcano', bg: '#ECE6FA', paper: '#F8F5FF', paper2: '#E4DCF7', ink: '#2A1F4A', ink2: '#584A86', gold: '#7E6BC4', goldLight: '#C9BEF0', goldDark: '#4F3F94', bege: '#DDD3F5', sky: '#D9CFF6', hill: '#BBAEEA', frame: '#EFEAFC', frame2: '#A898E0', yellow: '#B9A6F2', brown: '#5B47A8', head: '#4F3F94' },
    nobre: { nome: 'Nobre', bg: '#F8EEDC', paper: '#FFF9EE', paper2: '#F4E6CC', ink: '#3A0F16', ink2: '#6E2A33', gold: '#B8892B', goldLight: '#E3C887', goldDark: '#7E5A14', bege: '#F0DDB8', sky: '#EBC9C3', hill: '#C98C8C', frame: '#FAF0DE', frame2: '#CFA85A', yellow: '#E8C45E', brown: '#7A1E2C', head: '#7A1E2C' },
    sombrio: { nome: 'Sombrio', bg: '#2A2523', paper: '#38312D', paper2: '#312B28', ink: '#EFE4D2', ink2: '#BDB0A0', gold: '#8C7B6A', goldLight: '#5A4F47', goldDark: '#C9B8A0', bege: '#433A35', sky: '#4A403B', hill: '#2F2926', frame: '#302A27', frame2: '#6E6158', yellow: '#DD665E', brown: '#7A2E28', head: '#4A2A26', bannerInk: '#F4E9DA', escuro: true },
    natural: { nome: 'Natural', bg: '#EEF6EC', paper: '#FBFFF8', paper2: '#E6F2E4', ink: '#203A2E', ink2: '#466454', gold: '#5F9A72', goldLight: '#B9DBC2', goldDark: '#3D6F51', bege: '#DDEEDC', sky: '#DDF0E2', hill: '#BFDDC5', frame: '#E3F2E2', frame2: '#9CC8A8', yellow: '#CDE07A', brown: '#3D6F51', head: '#2F5D4A' },
    luxuoso: { nome: 'Luxuoso', bg: '#FBF7EF', paper: '#FFFDF8', paper2: '#F3ECDF', ink: '#1E1B17', ink2: '#5C554A', gold: '#A8842C', goldLight: '#E2D3AE', goldDark: '#6F5718', bege: '#F1E9D8', sky: '#EFE6D4', hill: '#D9C9A6', frame: '#FFFDF8', frame2: '#1E1B17', yellow: '#E7CF8A', brown: '#1E1B17', head: '#1E1B17' },
    periferia: { nome: 'Periferia', bg: '#E9E3D6', paper: '#F6F1E6', paper2: '#E2DACA', ink: '#2E2A24', ink2: '#5E574A', gold: '#7C8C7A', goldLight: '#C5CCBF', goldDark: '#4F5E4D', bege: '#DCD3C1', sky: '#CFD8D2', hill: '#A9B5AC', frame: '#EFEAE0', frame2: '#9AA597', yellow: '#E8914A', brown: '#C2652A', head: '#37696A' },
    clandestino: { nome: 'Clandestino', bg: '#2A2118', paper: '#362A1E', paper2: '#30251B', ink: '#F0E0C2', ink2: '#C2AD8A', gold: '#B07A33', goldLight: '#5C4528', goldDark: '#E0B070', bege: '#43341F', sky: '#3A2C1D', hill: '#241B12', frame: '#2F2419', frame2: '#7A5A30', yellow: '#F2A541', brown: '#8A5A20', head: '#5A3E1C', bannerInk: '#F6E6C8', escuro: true }
};

export const MOLDURAS = [{ id: 'dupla', nome: 'Dourada dupla' }, { id: 'simples', nome: 'Simples' }, { id: 'tracejada', nome: 'Tracejada' }];
export const ABAS = [{ id: 'hexagono', nome: 'Hexágono' }, { id: 'arredondada', nome: 'Arredondada' }, { id: 'reta', nome: 'Reta' }];

export const TEMAS_EEM = {
    pergaminho: { nome: 'Pergaminho', fonteTitulo: 'rustico', fonteTexto: 'sans', paleta: 'pergaminho', textura: 'lisa', moldura: 'dupla', abas: 'hexagono', traco: 'medio' },
    rustico: { nome: 'Rústico', fonteTitulo: 'rustico', fonteTexto: 'sans', paleta: 'rustico', textura: 'tabuas', moldura: 'dupla', abas: 'arredondada', traco: 'medio' },
    arcano: { nome: 'Arcano', fonteTitulo: 'arcano', fonteTexto: 'sans', paleta: 'arcano', textura: 'estrelas', moldura: 'dupla', abas: 'hexagono', traco: 'fino' },
    nobre: { nome: 'Nobre', fonteTitulo: 'nobre', fonteTexto: 'sans', paleta: 'nobre', textura: 'trelica', moldura: 'dupla', abas: 'reta', traco: 'medio' },
    sombrio: { nome: 'Sombrio', fonteTitulo: 'sombrio', fonteTexto: 'sans', paleta: 'sombrio', textura: 'lisa', moldura: 'simples', abas: 'reta', traco: 'grosso' },
    natural: { nome: 'Natural', fonteTitulo: 'natural', fonteTexto: 'sans', paleta: 'natural', textura: 'folhas', moldura: 'dupla', abas: 'arredondada', traco: 'medio' },
    luxuoso: { nome: 'Luxuoso', fonteTitulo: 'luxuoso', fonteTexto: 'sans', paleta: 'luxuoso', textura: 'linhas', moldura: 'simples', abas: 'reta', traco: 'fino' },
    periferia: { nome: 'Periferia urbana', fonteTitulo: 'periferia', fonteTexto: 'sans', paleta: 'periferia', textura: 'remendos', moldura: 'tracejada', abas: 'arredondada', traco: 'grosso' },
    clandestino: { nome: 'Mercado clandestino', fonteTitulo: 'clandestino', fonteTexto: 'sans', paleta: 'clandestino', textura: 'fumaca', moldura: 'tracejada', abas: 'reta', traco: 'medio' }
};

/* ------------------------------ Resolução ------------------------------ */

const achar = (lista, id) => lista.find((x) => x.id === id) ?? lista[0];

export function temasDoEstilo(estilo) {
    const proprios = game.settings.get('loja-premium', 'temasProprios') ?? {};
    const base = estilo === 'eem' ? TEMAS_EEM : TEMAS_DH;
    const meus = Object.fromEntries(Object.entries(proprios).filter(([, t]) => t.estilo === estilo));
    return { ...base, ...meus };
}

/** Peças do tema de uma loja (tema base + peças trocadas pelo seletor). */
export function pecasDoTema(loja, estilo) {
    const temas = temasDoEstilo(estilo);
    const base = temas[loja.tema?.base] ?? Object.values(temas)[0];
    return { ...base, ...(loja.tema?.pecas ?? {}) };
}

/** Variáveis CSS do tema. */
export function variaveisTema(loja, estilo) {
    const p = pecasDoTema(loja, estilo);
    const destaque = loja.tema?.destaque;
    const fd = (achar(FONTES_TITULO, p.fonteTitulo)?.valor) ?? F.pergaminho;
    const fb = achar(FONTES_TEXTO, p.fonteTexto).valor;
    const tex = achar(TEXTURAS, p.textura).valor;
    const traco = achar(TRACOS, p.traco).valor;
    if (estilo === 'eem') {
        const c = { ...EEM_BASE, ...(PALETAS_EEM[p.paleta] ?? PALETAS_EEM.pergaminho) };
        if (destaque) c.yellow = destaque;
        return {
            '--lp-font-d': fd, '--lp-font-b': fb, '--lp-tex': tex, '--lp-stroke': traco,
            '--lp-bg': c.bg, '--lp-paper': c.paper, '--lp-paper2': c.paper2, '--lp-ink': c.ink, '--lp-ink2': c.ink2,
            '--lp-gold': c.gold, '--lp-gold-light': c.goldLight, '--lp-gold-dark': c.goldDark, '--lp-yellow': c.yellow,
            '--lp-brown': c.brown, '--lp-head': c.head, '--lp-bege': c.bege, '--lp-sky': c.sky, '--lp-hill': c.hill,
            '--lp-frame': c.frame, '--lp-frame2': c.frame2, '--lp-banner-ink': c.bannerInk,
            // Nomes comuns aos dois estilos, usados pelas peças compartilhadas
            '--lp-panel': c.paper, '--lp-panel2': c.paper2, '--lp-line': c.goldLight, '--lp-text': c.ink, '--lp-dim': c.ink2,
            '--lp-accent': c.yellow, '--lp-on-accent': c.escuro ? '#1c120a' : '#2f1c0c', '--lp-tinta': c.goldDark, '--lp-border': '1.5px solid', '--lp-r': '8px',
            classes: `lp-moldura-${p.moldura ?? 'dupla'} lp-abas-${p.abas ?? 'hexagono'}${c.escuro ? ' lp-escuro' : ' lp-claro'} lp-tema-${p.paleta}`
        };
    }
    const c = { ...(PALETAS_DH[p.paleta] ?? PALETAS_DH.rustico) };
    if (destaque) c.accent = destaque;
    return {
        '--lp-font-d': fd, '--lp-font-b': fb, '--lp-tex': tex, '--lp-stroke': traco,
        '--lp-bg': c.bg, '--lp-panel': c.panel, '--lp-panel2': c.panel2, '--lp-line': c.line, '--lp-text': c.text, '--lp-dim': c.dim,
        '--lp-accent': c.accent, '--lp-on-accent': c.onAccent, '--lp-tinta': loja.tema?.destaque ? c.accent : c.tinta ?? (c.claro ? '#71550f' : c.accent), '--lp-sky-a': c.skyA, '--lp-sky-b': c.skyB,
        '--lp-border': achar(CONTORNOS, p.contorno).valor, '--lp-r': `${achar(CANTOS, p.cantos).valor}px`,
        classes: `${c.claro ? 'lp-claro' : ''} lp-tema-${p.paleta ?? 'rustico'}`
    };
}

export function estiloInline(vars) {
    return Object.entries(vars).filter(([k]) => k.startsWith('--')).map(([k, v]) => `${k}: ${v}`).join('; ');
}

/** Peças disponíveis no seletor, por estilo. */
export function opcoesSeletor(estilo) {
    const paletas = estilo === 'eem' ? PALETAS_EEM : PALETAS_DH;
    const grupos = [
        { chave: 'fonteTitulo', nome: 'Fonte dos títulos', opcoes: FONTES_TITULO.map((f) => ({ ...f, amostra: `font-family:${f.valor};font-size:18px;font-weight:800`, texto: 'Aa Loja' })) },
        { chave: 'paleta', nome: 'Paleta de cores', opcoes: Object.entries(paletas).map(([id, c]) => ({ id, nome: c.nome, amostra: `display:block;width:58px;height:20px;border-radius:3px;background:linear-gradient(90deg, ${c.bg} 0 25%, ${c.panel2 ?? c.paper2} 25% 50%, ${c.line ?? c.gold} 50% 75%, ${c.accent ?? c.yellow ?? '#F2C14E'} 75%)`, texto: '' })) },
        { chave: 'textura', nome: 'Textura do fundo', opcoes: TEXTURAS.map((t) => ({ ...t, amostra: 'font-size:11px', texto: t.nome })) }
    ];
    if (estilo === 'eem') {
        grupos.push({ chave: 'moldura', nome: 'Moldura', opcoes: MOLDURAS.map((m) => ({ ...m, amostra: '', texto: m.nome })) });
        grupos.push({ chave: 'abas', nome: 'Abas das seções', opcoes: ABAS.map((m) => ({ ...m, amostra: '', texto: m.nome })) });
    } else {
        grupos.splice(1, 0, { chave: 'fonteTexto', nome: 'Fonte do texto', opcoes: FONTES_TEXTO.map((f) => ({ ...f, amostra: `font-family:${f.valor};font-size:15px`, texto: f.nome })) });
        grupos.push({ chave: 'contorno', nome: 'Contorno', opcoes: CONTORNOS.map((c) => ({ ...c, amostra: `padding:3px 8px;border:${c.valor} currentColor;border-radius:3px`, texto: c.nome })) });
        grupos.push({ chave: 'cantos', nome: 'Cantos', opcoes: CANTOS.map((c) => ({ ...c, amostra: `padding:3px 10px;border:1px solid currentColor;border-radius:${c.valor}px`, texto: c.nome })) });
    }
    grupos.push({ chave: 'traco', nome: 'Traço dos ícones', opcoes: TRACOS.map((t) => ({ ...t, amostra: `font-weight:${t.valor > 2 ? 800 : t.valor > 1.5 ? 600 : 400}`, texto: t.nome })) });
    return grupos;
}

export function sortearPecas(estilo) {
    const g = opcoesSeletor(estilo);
    return Object.fromEntries(g.map((x) => [x.chave, x.opcoes[Math.floor(Math.random() * x.opcoes.length)].id]));
}
