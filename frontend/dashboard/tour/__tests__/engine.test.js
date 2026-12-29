// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { createTour, decideAutoStart, selectSteps } from '../engine.js';
import { MAX_STEPS, TOUR_STEPS, TOUR_VERSION } from '../steps.js';

const mk = (id, extra = {}) => ({ id, since: 1, title: id, body: id, targets: [id], ...extra });
const ctx = (over = {}) => ({ isPremium: false, isLoggedIn: false, isMobile: false, ...over });

function setup(steps, { missing = [] } = {}) {
    const shown = [];
    const onEnd = vi.fn();
    const leave = vi.fn();
    const tour = createTour({
        steps,
        resolve: async (s) => !missing.includes(s.id),
        leave,
        onChange: (v) => shown.push(v),
        onEnd
    });
    return { tour, shown, onEnd, leave };
}

describe('selectSteps', () => {
    it('filtra por when (Trade Bot só premium/owner)', () => {
        expect(selectSteps(TOUR_STEPS, ctx()).some((s) => s.id === 'trade-bot')).toBe(false);
        expect(selectSteps(TOUR_STEPS, ctx({ isPremium: true })).some((s) => s.id === 'trade-bot')).toBe(true);
    });

    it('respeita o máximo: opcionais caem primeiro e o Trade Bot (premium) fica', () => {
        const free = selectSteps(TOUR_STEPS, ctx());
        const premium = selectSteps(TOUR_STEPS, ctx({ isPremium: true }));
        expect(free.length).toBeLessThanOrEqual(MAX_STEPS);
        expect(premium.length).toBeLessThanOrEqual(MAX_STEPS);
        expect(free.some((s) => s.id === 'market-exit')).toBe(true);
        expect(premium.some((s) => s.id === 'market-exit')).toBe(false);
        expect(premium.at(-1).id).toBe('tour-again');
    });

    it('promete o alerta só com o painel aberto e traz o aviso legal na boas-vindas', () => {
        const alerts = TOUR_STEPS.find((s) => s.id === 'alerts');
        expect(alerts.body).toMatch(/enquanto o painel estiver aberto/);
        expect(TOUR_STEPS[0].notice).toBe(true);
    });

    it('seenVersion > 0 mostra só passos novos (since)', () => {
        const steps = [mk('a'), mk('b', { since: 2 }), mk('c', { since: 3 })];
        expect(selectSteps(steps, ctx(), { seenVersion: 1 }).map((s) => s.id)).toEqual(['b', 'c']);
        expect(selectSteps(steps, ctx(), { seenVersion: 3 })).toEqual([]);
    });
});

describe('decideAutoStart', () => {
    it('sem registro: tour completo', () => {
        const d = decideAutoStart(null, TOUR_STEPS, ctx(), TOUR_VERSION);
        expect(d.start).toBe(true);
        expect(d.news).toBe(false);
    });
    it('concluído/pulado na versão atual: não abre', () => {
        expect(decideAutoStart({ status: 'completed', version: TOUR_VERSION }, TOUR_STEPS, ctx(), TOUR_VERSION).start).toBe(false);
        expect(decideAutoStart({ status: 'skipped', version: TOUR_VERSION }, TOUR_STEPS, ctx(), TOUR_VERSION).start).toBe(false);
    });
    it('versão nova com passos novos: só as novidades', () => {
        const steps = [mk('a'), mk('b', { since: 2 })];
        const d = decideAutoStart({ status: 'completed', version: 1 }, steps, ctx(), 2);
        expect(d).toMatchObject({ start: true, news: true });
        expect(d.steps.map((s) => s.id)).toEqual(['b']);
    });
    it('versão nova sem passos novos: não abre', () => {
        expect(decideAutoStart({ status: 'completed', version: 1 }, [mk('a')], ctx(), 2).start).toBe(false);
    });
});

describe('createTour', () => {
    it('avança, volta e conclui no último', async () => {
        const { tour, shown, onEnd } = setup([mk('a'), mk('b'), mk('c')]);
        await tour.start();
        expect(shown.at(-1)).toMatchObject({ index: 0, total: 3, isFirst: true });
        await tour.next();
        await tour.next();
        expect(shown.at(-1)).toMatchObject({ index: 2, isLast: true });
        await tour.prev();
        expect(shown.at(-1).step.id).toBe('b');
        await tour.next();
        await tour.next(); // além do último
        expect(onEnd).toHaveBeenCalledWith('completed');
        expect(onEnd).toHaveBeenCalledTimes(1);
    });

    it('prev no primeiro não faz nada', async () => {
        const { tour, shown } = setup([mk('a'), mk('b')]);
        await tour.start();
        await tour.prev();
        expect(shown).toHaveLength(1);
    });

    it('pula passo cujo alvo some e encolhe o total', async () => {
        const { tour, shown } = setup([mk('a'), mk('b'), mk('c')], { missing: ['b'] });
        await tour.start();
        await tour.next();
        expect(shown.at(-1)).toMatchObject({ index: 1, total: 2 });
        expect(shown.at(-1).step.id).toBe('c');
        await tour.prev();
        expect(shown.at(-1).step.id).toBe('a');
    });

    it('passo que lança no resolve é descartado sem quebrar', async () => {
        const shown = [];
        const tour = createTour({
            steps: [mk('a'), mk('b')],
            resolve: async (s) => {
                if (s.id === 'a') throw new Error('falhou');
                return true;
            },
            onChange: (v) => shown.push(v)
        });
        await tour.start();
        expect(shown[0]).toMatchObject({ index: 0, total: 1 });
        expect(shown[0].step.id).toBe('b');
    });

    it('voltar com os anteriores ausentes mantém o passo atual coerente', async () => {
        let hideA = false;
        const shown = [];
        const tour = createTour({ steps: [mk('a'), mk('b')], resolve: async (s) => !(hideA && s.id === 'a'), onChange: (v) => shown.push(v) });
        await tour.start();
        await tour.next();
        hideA = true;
        await tour.prev();
        expect(shown.at(-1)).toMatchObject({ index: 0, total: 1, isFirst: true });
        expect(shown.at(-1).step.id).toBe('b');
    });

    it('pular e concluir chamam onEnd uma única vez', async () => {
        const a = setup([mk('a'), mk('b')]);
        await a.tour.start();
        a.tour.skip();
        a.tour.finish();
        expect(a.onEnd).toHaveBeenCalledTimes(1);
        expect(a.onEnd).toHaveBeenCalledWith('skipped');
        expect(a.leave).toHaveBeenCalled();
        const b = setup([mk('a')]);
        await b.tour.start();
        b.tour.finish();
        expect(b.onEnd).toHaveBeenCalledWith('completed');
    });

    it('nenhum passo resolve: termina como empty (não conta como visto)', async () => {
        const { tour, shown, onEnd } = setup([mk('a')], { missing: ['a'] });
        await tour.start();
        expect(shown).toHaveLength(0);
        expect(onEnd).toHaveBeenCalledWith('empty');
    });

    it('when por passo é reavaliado em cada entrada', async () => {
        let premium = false;
        const shown = [];
        const tour = createTour({
            steps: [mk('a'), mk('bot', { when: () => premium }), mk('z')],
            when: (s) => (s.when ? s.when() : true),
            resolve: async () => true,
            onChange: (v) => shown.push(v)
        });
        await tour.start();
        premium = true; // plano chegou durante o tour
        await tour.next();
        expect(shown.at(-1).step.id).toBe('bot');
    });
});
