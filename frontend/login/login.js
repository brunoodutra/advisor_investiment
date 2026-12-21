import '../shared/fonts.css';
import '../shared/tokens.css';
import './login.css';

import { authActions } from '../shared/auth/actions.js';
import { isConfigured } from '../shared/auth/client.js';
import { mapAuthError } from '../shared/auth/errors.js';
import { PASSWORD_RULES, isValidEmail, validatePassword } from '../shared/auth/password.js';
import { DEFAULT_NEXT, consumeRememberedNext, safeNext } from '../shared/auth/redirect.js';
import { getSession, onAuthChange } from '../shared/auth/session.js';

const $ = (id) => document.getElementById(id);
const RESEND_COOLDOWN_S = 60;

const params = new URLSearchParams(location.search);
const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
const mode = params.get('mode');
const next = params.has('next') ? safeNext(params.get('next')) : consumeRememberedNext() || DEFAULT_NEXT;

let busy = false;
let pendingEmail = '';
let recovering = false;
let resendTimer = null;

/* ---------- Utilidades de UI ---------- */

function showView(name, { focus = true } = {}) {
    document.querySelectorAll('[data-view]').forEach((el) => {
        el.hidden = el.dataset.view !== name;
    });
    if (!focus) return;
    const view = document.querySelector(`[data-view="${name}"]`);
    const target = view?.querySelector('input:not([type="checkbox"]), h1, button');
    if (target) {
        if (target.tagName === 'H1') target.tabIndex = -1;
        target.focus({ preventScroll: true });
    }
}

function setText(el, message) {
    el.textContent = message || '';
    el.hidden = !message;
}

function setFieldError(inputId, message) {
    const input = $(inputId);
    const err = $(`${inputId}-err`);
    if (!input || !err) return;
    setText(err, message);
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
}

function clearForm(form) {
    form.querySelectorAll('input').forEach((i) => i.removeAttribute('aria-invalid'));
    form.querySelectorAll('.field__error, .form-error').forEach((el) => setText(el, ''));
}

function setBusy(form, button, isBusy) {
    busy = isBusy;
    button.setAttribute('aria-busy', String(isBusy));
    button.disabled = isBusy;
    form.querySelectorAll('input').forEach((i) => {
        i.disabled = isBusy;
    });
    if (!isBusy) form.querySelector('[aria-invalid="true"]')?.focus();
}

function notice(message) {
    const el = $('page-notice');
    setText(el, message);
}

function redirect(to) {
    location.replace(to);
}

/* ---------- Senha: requisitos e mostrar/ocultar ---------- */

function mountRules(listId, inputId) {
    const list = $(listId);
    list.replaceChildren(
        ...PASSWORD_RULES.map(({ id, label }) => {
            const li = document.createElement('li');
            li.dataset.rule = id;
            li.dataset.ok = 'false';
            li.textContent = label;
            return li;
        })
    );
    const update = () => {
        const { rules } = validatePassword($(inputId).value);
        rules.forEach((r) => {
            const li = list.querySelector(`[data-rule="${r.id}"]`);
            if (li) li.dataset.ok = String(r.ok);
        });
    };
    $(inputId).addEventListener('input', update);
    update();
}

document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
        const input = $(btn.dataset.togglePassword);
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.textContent = show ? 'Ocultar' : 'Mostrar';
        btn.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
        btn.setAttribute('aria-pressed', String(show));
    });
});

/* ---------- Abas ---------- */

function setTab(which, { focus = false } = {}) {
    const isLogin = which !== 'signup';
    $('tab-login').setAttribute('aria-selected', String(isLogin));
    $('tab-signup').setAttribute('aria-selected', String(!isLogin));
    $('tab-login').tabIndex = isLogin ? 0 : -1;
    $('tab-signup').tabIndex = isLogin ? -1 : 0;
    $('form-login').hidden = !isLogin;
    $('form-signup').hidden = isLogin;
    $('google-btn-label').textContent = isLogin ? 'Continuar com Google' : 'Cadastrar com Google';
    const url = new URL(location.href);
    if (isLogin) url.searchParams.delete('mode');
    else url.searchParams.set('mode', 'signup');
    history.replaceState(null, '', url);
    if (focus) (isLogin ? $('login-email') : $('signup-name')).focus();
}

$('tab-login').addEventListener('click', () => setTab('login'));
$('tab-signup').addEventListener('click', () => setTab('signup'));
document.querySelector('.tabs').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const goSignup = $('tab-login').getAttribute('aria-selected') === 'true';
    setTab(goSignup ? 'signup' : 'login');
    (goSignup ? $('tab-signup') : $('tab-login')).focus();
});

document.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => {
        const target = btn.dataset.go;
        if (target === 'credentials') {
            showView('credentials', { focus: false });
            setTab('login', { focus: true });
        } else {
            if (target === 'reset-request' && !$('reset-email').value) $('reset-email').value = pendingEmail;
            showView(target);
        }
    });
});

$('to-reset').addEventListener('click', () => {
    $('reset-email').value = $('login-email').value.trim();
    showView('reset-request');
});

/* ---------- Validação inline ---------- */

function validateEmailField(id) {
    const value = $(id).value.trim();
    const msg = !value ? 'Informe seu e-mail.' : !isValidEmail(value) ? 'Digite um e-mail válido, como nome@exemplo.com.' : '';
    setFieldError(id, msg);
    return !msg;
}

['login-email', 'signup-email', 'reset-email'].forEach((id) => {
    $(id).addEventListener('blur', () => {
        if ($(id).value.trim()) validateEmailField(id);
    });
    $(id).addEventListener('input', () => {
        if ($(id).getAttribute('aria-invalid')) validateEmailField(id);
    });
});

function focusFirstInvalid(form) {
    form.querySelector('[aria-invalid="true"]')?.focus();
}

/* ---------- Entrar ---------- */

$('form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    clearForm(form);
    $('login-resend').hidden = true;

    const okEmail = validateEmailField('login-email');
    const password = $('login-password').value;
    const okPass = Boolean(password);
    if (!okPass) setFieldError('login-password', 'Informe sua senha.');
    if (!okEmail || !okPass) return focusFirstInvalid(form);

    const email = $('login-email').value.trim();
    pendingEmail = email;
    setBusy(form, $('login-submit'), true);
    const result = await authActions.signInPassword({ email, password });
    if (result.ok) return redirect(next);

    setBusy(form, $('login-submit'), false);
    setText($('login-error'), result.error.message);
    $('login-resend').hidden = result.error.code !== 'email_not_confirmed';
    $('login-password').focus();
    $('login-password').select();
});

$('login-resend-btn').addEventListener('click', async () => {
    const r = await authActions.resendConfirmation({ email: pendingEmail });
    setText($('login-error'), r.ok ? 'Reenviamos o e-mail de confirmação. Confira sua caixa de entrada.' : r.error.message);
});

/* ---------- Criar conta ---------- */

$('form-signup').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    clearForm(form);

    const name = $('signup-name').value.trim();
    const password = $('signup-password').value;
    const okName = name.length >= 2;
    if (!okName) setFieldError('signup-name', 'Informe seu nome.');
    const okEmail = validateEmailField('signup-email');
    const okPass = validatePassword(password).valid;
    if (!okPass) setFieldError('signup-password', 'A senha ainda não atende a todos os requisitos.');
    const okTerms = $('signup-terms').checked;
    if (!okTerms) setFieldError('signup-terms', 'Aceite os termos para criar a conta.');
    if (!okName || !okEmail || !okPass || !okTerms) return focusFirstInvalid(form);

    const email = $('signup-email').value.trim();
    pendingEmail = email;
    setBusy(form, $('signup-submit'), true);
    const result = await authActions.signUp({ email, password, name, next });
    setBusy(form, $('signup-submit'), false);

    if (!result.ok) {
        setText($('signup-error'), result.error.message);
        return;
    }
    if (result.data.needsEmailConfirmation) {
        $('verify-email').textContent = email;
        showView('verify');
        startResendCooldown();
        return;
    }
    redirect(next);
});

/* ---------- Verificação de e-mail ---------- */

function startResendCooldown() {
    clearInterval(resendTimer);
    const btn = $('verify-resend');
    let left = RESEND_COOLDOWN_S;
    btn.disabled = true;
    const tick = () => {
        if (left <= 0) {
            clearInterval(resendTimer);
            btn.disabled = false;
            btn.textContent = 'Reenviar e-mail';
            return;
        }
        btn.textContent = `Reenviar e-mail (${left}s)`;
        left -= 1;
    };
    tick();
    resendTimer = setInterval(tick, 1000);
}

$('verify-resend').addEventListener('click', async () => {
    setText($('verify-error'), '');
    $('verify-status').textContent = '';
    const r = await authActions.resendConfirmation({ email: pendingEmail });
    if (r.ok) {
        $('verify-status').textContent = 'E-mail reenviado. Confira sua caixa de entrada e o spam.';
        startResendCooldown();
    } else {
        setText($('verify-error'), r.error.message);
    }
});

/* ---------- Google ---------- */

$('google-btn').addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    const btn = $('google-btn');
    btn.setAttribute('aria-busy', 'true');
    btn.disabled = true;
    const result = await authActions.signInGoogle({ next });
    if (!result.ok) {
        busy = false;
        btn.removeAttribute('aria-busy');
        btn.disabled = false;
        const errorEl = $('form-login').hidden ? $('signup-error') : $('login-error');
        setText(errorEl, result.error.message);
    }
});

// Voltar do Google pelo botão "voltar" do navegador restaura a página congelada.
window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    busy = false;
    $('google-btn').disabled = false;
    $('google-btn').removeAttribute('aria-busy');
});

/* ---------- Recuperar senha ---------- */

$('form-reset').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    clearForm(form);
    if (!validateEmailField('reset-email')) return focusFirstInvalid(form);

    setBusy(form, $('reset-submit'), true);
    const result = await authActions.requestReset({ email: $('reset-email').value.trim() });
    setBusy(form, $('reset-submit'), false);
    if (!result.ok) return setText($('reset-error'), result.error.message);
    showView('reset-sent');
});

$('form-update').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    clearForm(form);
    const password = $('update-password').value;
    if (!validatePassword(password).valid) {
        setFieldError('update-password', 'A senha ainda não atende a todos os requisitos.');
        return focusFirstInvalid(form);
    }
    setBusy(form, $('update-submit'), true);
    const result = await authActions.updatePassword({ password });
    if (result.ok) return redirect(next);
    setBusy(form, $('update-submit'), false);
    setText($('update-error'), result.error.message);
});

/* ---------- Boot ---------- */

function pageErrorFromUrl() {
    const get = (k) => params.get(k) || hashParams.get(k);
    const error = get('error');
    const code = get('error_code');
    if (!error && !code) return null;
    // Limpa a URL para o aviso não reaparecer ao recarregar.
    const clean = new URL(location.href);
    ['error', 'error_code', 'error_description'].forEach((k) => clean.searchParams.delete(k));
    history.replaceState(null, '', `${clean.pathname}${clean.search}`);
    if (error === 'access_denied' && code !== 'otp_expired') return 'Login cancelado. Você pode tentar de novo quando quiser.';
    return mapAuthError({ code: code || 'unknown' }).message;
}

async function boot() {
    if (!isConfigured()) {
        console.error('[auth] VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY ausentes ou inválidas no build.');
        return showView('unavailable', { focus: false });
    }

    mountRules('signup-rules', 'signup-password');
    mountRules('update-rules', 'update-password');

    onAuthChange((event) => {
        if (event === 'PASSWORD_RECOVERY') {
            recovering = true;
            showView('reset-update');
        } else if (event === 'SIGNED_IN' && !recovering && mode !== 'reset') {
            redirect(next);
        }
    });

    const urlError = pageErrorFromUrl();
    const session = await getSession(); // aguarda a troca do código OAuth/e-mail (PKCE)

    if (mode === 'reset') {
        if (session) {
            recovering = true;
            return showView('reset-update');
        }
        return showView('reset-invalid', { focus: false });
    }
    if (session) return redirect(next);
    const failedReturn = params.has('code');

    showView('credentials', { focus: false });
    setTab(mode === 'signup' ? 'signup' : 'login');
    if (urlError) notice(urlError);
    else if (failedReturn) notice('Não foi possível concluir o login. Abra o site sempre pelo mesmo endereço (por exemplo, localhost) e tente de novo.');
    else if (params.get('reason') === 'expired') notice('Sua sessão expirou. Entre novamente.');
}

boot();
