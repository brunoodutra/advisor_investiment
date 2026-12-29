import { describe, expect, it } from 'vitest';
import { chatErrorMessage, chatHttpError, isBlockingChatStatus } from '../chatAccess.js';

describe('erros do chat', () => {
    it('401 e 503 têm texto próprio', () => {
        expect(chatErrorMessage(chatHttpError(401))).toBe('Sua sessão expirou. Entre de novo.');
        expect(chatErrorMessage(chatHttpError(503, 'x'))).toBe('Chat indisponível agora.');
    });
    it('outros erros usam o texto genérico', () => {
        expect(chatErrorMessage(chatHttpError(500))).toMatch(/Falha ao consultar/);
        expect(chatErrorMessage(new Error('rede'))).toMatch(/Falha ao consultar/);
    });
    it('só 401/503 pulam o fallback', () => {
        expect(isBlockingChatStatus(401)).toBe(true);
        expect(isBlockingChatStatus(503)).toBe(true);
        expect(isBlockingChatStatus(500)).toBe(false);
        expect(chatHttpError(404, 'nf').status).toBe(404);
    });
});
