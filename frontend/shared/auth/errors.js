/**
 * Traduz erros do Supabase Auth para mensagens pt-BR acionáveis.
 * O mapeamento usa `error.code` (estável), não o texto da mensagem (muda entre versões).
 */

/** @typedef {{code: string, message: string, recoverable: boolean}} AuthFailure */

const MESSAGES = {
    invalid_credentials: ['E-mail ou senha incorretos.', true],
    email_not_confirmed: ['Confirme seu e-mail antes de entrar. Podemos reenviar o link.', true],
    user_already_exists: ['Já existe uma conta com este e-mail. Entre ou recupere a senha.', true],
    email_exists: ['Já existe uma conta com este e-mail. Entre ou recupere a senha.', true],
    weak_password: ['Senha fraca. Use 8 ou mais caracteres, com maiúscula, minúscula, número e símbolo.', true],
    same_password: ['A nova senha precisa ser diferente da atual.', true],
    over_request_rate_limit: ['Muitas tentativas. Aguarde alguns minutos e tente de novo.', true],
    over_email_send_rate_limit: ['Já enviamos um e-mail há pouco. Aguarde um minuto para pedir outro.', true],
    signup_disabled: ['Novos cadastros estão desativados no momento.', false],
    provider_disabled: ['Entrar com este provedor não está disponível agora.', false],
    validation_failed: ['Confira os dados informados e tente de novo.', true],
    email_address_invalid: ['Informe um e-mail válido.', true],
    session_expired: ['Sua sessão expirou. Entre novamente.', true],
    session_not_found: ['Sua sessão expirou. Entre novamente.', true],
    refresh_token_not_found: ['Sua sessão expirou. Entre novamente.', true],
    user_banned: ['Esta conta está suspensa. Entre em contato com o suporte.', false],
    otp_expired: ['O link expirou ou já foi usado. Peça um novo.', true],
    flow_state_expired: ['O link expirou. Peça um novo.', true],
    flow_state_not_found: ['O link expirou. Peça um novo.', true],
    reauthentication_needed: ['Por segurança, entre novamente para alterar a senha.', true]
};

const NETWORK_MESSAGE = 'Não foi possível conectar. Verifique sua internet e tente de novo.';
const TIMEOUT_MESSAGE = 'A resposta demorou demais. Tente de novo.';
const UNKNOWN_MESSAGE = 'Algo deu errado. Tente de novo em instantes.';
const NOT_CONFIGURED_MESSAGE = 'Login indisponível no momento.';

/**
 * @param {unknown} error
 * @returns {AuthFailure}
 */
export function mapAuthError(error) {
    if (!error) return { code: 'unknown', message: UNKNOWN_MESSAGE, recoverable: true };

    const e = /** @type {any} */ (error);
    const code = typeof e.code === 'string' ? e.code : '';

    if (code === 'not_configured') return { code, message: NOT_CONFIGURED_MESSAGE, recoverable: false };
    if (code === 'timeout') return { code, message: TIMEOUT_MESSAGE, recoverable: true };

    if (code && MESSAGES[code]) {
        const [message, recoverable] = MESSAGES[code];
        return { code, message, recoverable };
    }

    // Falha de rede: supabase-js usa AuthRetryableFetchError (status 0) ou TypeError do fetch.
    if (
        e.name === 'AuthRetryableFetchError' ||
        e.status === 0 ||
        (e.name === 'TypeError' && /fetch|network/i.test(String(e.message)))
    ) {
        return { code: 'network', message: NETWORK_MESSAGE, recoverable: true };
    }

    if (e.status === 429) return { ...mapAuthError({ code: 'over_request_rate_limit' }) };
    if (e.status >= 500) {
        return { code: 'server_error', message: 'O serviço de login está instável. Tente de novo em instantes.', recoverable: true };
    }

    return { code: code || 'unknown', message: UNKNOWN_MESSAGE, recoverable: true };
}

/** Erro padronizado para o cliente não configurado. */
export function notConfiguredError() {
    return Object.assign(new Error('Supabase não configurado'), { code: 'not_configured' });
}

/** Erro padronizado de timeout. */
export function timeoutError() {
    return Object.assign(new Error('timeout'), { code: 'timeout' });
}
