import { daggerheart } from './daggerheart.mjs';
import { eem } from './eem.mjs';

const ADAPTADORES = { daggerheart, 'land-of-eem-rpg': eem };

/** Adaptador do sistema do mundo atual (ou null se não houver suporte). */
export function sistema() {
    return ADAPTADORES[game.system.id] ?? null;
}

export function sistemaSuportado() {
    return !!sistema();
}
