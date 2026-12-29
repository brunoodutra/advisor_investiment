/** Erros do chat: 401 (sessão) e 503 (indisponível) têm texto próprio. */

export function isBlockingChatStatus(status) {
    return status === 401 || status === 503;
}

export function chatHttpError(status, body = '') {
    const error = new Error(`HTTP ${status}${body ? `: ${body}` : ''}`);
    error.status = status;
    return error;
}

export function chatErrorMessage(error) {
    const status = error?.status;
    if (status === 401) return 'Sua sessão expirou. Entre de novo.';
    if (status === 503) return 'Chat indisponível agora.';
    return 'Falha ao consultar a IA. Tente novamente em instantes.';
}
