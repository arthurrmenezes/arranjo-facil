import { describe, expect, it } from 'vitest';
import { errorStatus, errorText } from './errors';

const apiError = (status: number, data: unknown) => ({ response: { status, data } });

describe('errorText', () => {
    it('usa o texto que a API devolveu', () => {
        expect(errorText(apiError(400, 'Senha atual incorreta.'), 'padrão')).toBe('Senha atual incorreta.');
    });
    it('junta a lista de erros do Identity', () => {
        expect(errorText(apiError(400, [{ description: 'Senha curta.' }, { description: 'Falta número.' }]), 'padrão')).toBe('Senha curta. Falta número.');
    });
    it('junta os erros de validação do ASP.NET', () => {
        expect(errorText(apiError(400, { errors: { Title: ['Obrigatório'], Key: ['Muito longo'] } }), 'padrão')).toBe('Obrigatório Muito longo');
    });
    it('cai no texto padrão sem resposta (sem internet) ou com corpo desconhecido', () => {
        expect(errorText(new Error('Network Error'), 'padrão')).toBe('padrão');
        expect(errorText(apiError(500, ''), 'padrão')).toBe('padrão');
        expect(errorText(undefined, 'padrão')).toBe('padrão');
    });
});

describe('errorStatus', () => {
    it('devolve o código HTTP, ou nada quando não houve resposta', () => {
        expect(errorStatus(apiError(403, ''))).toBe(403);
        expect(errorStatus(new Error('Network Error'))).toBeUndefined();
    });
});
