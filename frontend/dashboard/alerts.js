import { state } from './state.js';
import { ensureAuthReady, getSupabaseClient, isLoggedIn } from './auth.js';
import { showNotification } from './ui.js';
import { CONFIG } from './config.js';
import { escapeHtml } from './utils.js';
import { fetchData } from './api.js';
import { createModal } from './modalA11y.js';
import {
    CHECK_INTERVAL_MS, allowedForGuest, conditionText, runCheck, statusText, triggerMessage, validPrice
} from './alertsEngine.js';

let alertsSchemaNotified = false;

function getAlertsStorageKey() {
    const userId = state.auth?.user?.id || 'guest';
    return `cryptoDashboardAlerts:${userId}`;
}

function readLocalAlerts() {
    try {
        const raw = localStorage.getItem(getAlertsStorageKey());
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function writeLocalAlerts(alerts) {
    localStorage.setItem(getAlertsStorageKey(), JSON.stringify(Array.isArray(alerts) ? alerts : []));
}

function uuid() {
    try {
        return crypto.randomUUID();
    } catch {
        return String(Date.now()) + '-' + Math.random().toString(16).slice(2);
    }
}

function setAlertBadge(count) {
    // O shell (menu e barra inferior) escuta e atualiza todos os selos.
    window.dispatchEvent(new CustomEvent('alerts:count', { detail: { count: count || 0 } }));
}

function renderAlerts() {
    const container = document.getElementById('alerts-list');
    if (!container) return;

    if (!state.alerts?.length) {
        container.innerHTML = `<p class="text-gray-400 text-center py-8">Nenhum alerta configurado</p>`;
        setAlertBadge(0);
        return;
    }

    container.innerHTML = state.alerts.map(a => {
        const enabled = a.enabled !== false;
        const triggered = !enabled && Boolean(a.last_triggered_at);
        return `
            <div class="flex items-center justify-between py-3 border-b border-gray-700">
                <div>
                    <div class="font-semibold">${escapeHtml(conditionText(a))}</div>
                    <div class="text-xs text-gray-400">${escapeHtml(statusText(a))}${a.note ? ` • ${escapeHtml(a.note)}` : ''}</div>
                </div>
                <div class="flex items-center space-x-2">
                    <button class="nav-btn" data-alert-toggle="${escapeHtml(a.id)}">${enabled ? 'Pausar' : triggered ? 'Reativar' : 'Ativar'}</button>
                    <button class="nav-btn" data-alert-delete="${escapeHtml(a.id)}">Excluir</button>
                </div>
            </div>
        `;
    }).join('');

    setAlertBadge(state.alerts.length);
}

async function fetchAlerts() {
    await ensureAuthReady();
    const supabase = getSupabaseClient();
    if (!isLoggedIn() || !supabase) {
        return readLocalAlerts();
    }

    const userId = state.auth.user.id;
    const { data, error } = await supabase
        .from('alerts')
        .select('id,user_id,crypto_id,crypto_symbol,operator,target_price,enabled,note,created_at,updated_at,last_triggered_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
}

export async function refreshAlerts() {
    try {
        state.alerts = await fetchAlerts();
        renderAlerts();
    } catch (error) {
        console.error('Falha ao carregar alertas:', error);
        if (!alertsSchemaNotified && error?.code === 'PGRST205') {
            alertsSchemaNotified = true;
            showNotification('Supabase: tabela alerts não existe. Execute supabase/schema.sql no SQL Editor e recarregue.', 'error');
            state.alerts = readLocalAlerts();
            renderAlerts();
            return;
        }
        state.alerts = readLocalAlerts();
        renderAlerts();
        showNotification('Falha ao carregar alertas do Supabase. Usando alertas locais.', 'info');
    }
}

let alertModal = null;

function getAlertModal() {
    if (alertModal) return alertModal;
    const overlay = document.getElementById('alert-modal');
    if (!overlay) return null;
    alertModal = createModal({
        overlay,
        labelledBy: 'alert-modal-title',
        display: 'block',
        initialFocus: () => document.getElementById('alert-price')
    });
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay || e.target === overlay.firstElementChild) alertModal.close();
    });
    return alertModal;
}

function fillCryptoOptions() {
    const cryptoSel = document.getElementById('alert-crypto');
    if (!cryptoSel) return;
    // Visitante: só BTC (alertas salvos no navegador).
    const list = isLoggedIn() ? CONFIG.cryptos : CONFIG.cryptos.filter((c) => allowedForGuest(c.id));
    cryptoSel.innerHTML = list.map(c => `<option value="${c.id}">${escapeHtml(c.name)} (${escapeHtml(c.symbol)})</option>`).join('');
}

function openAlertModal() {
    const modal = getAlertModal();
    if (!modal) return;
    fillCryptoOptions();
    modal.open();
}

function closeAlertModal() {
    getAlertModal()?.close();
}

/** Só no clique de salvar; falha silenciosa (alguns navegadores/celulares não têm a API). */
function requestNotifyPermission() {
    try {
        if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
            const r = Notification.requestPermission();
            if (r && typeof r.catch === 'function') r.catch(() => {});
        }
    } catch {
        /* sem suporte */
    }
}

async function createAlertFromForm() {
    await ensureAuthReady();
    const loggedIn = isLoggedIn();
    const supabase = getSupabaseClient();

    const cryptoId = document.getElementById('alert-crypto')?.value;
    const operator = document.getElementById('alert-operator')?.value;
    const priceStr = document.getElementById('alert-price')?.value;
    const note = document.getElementById('alert-note')?.value?.trim() || null;
    const enabled = Boolean(document.getElementById('alert-enabled')?.checked);

    const crypto = CONFIG.cryptos.find(c => c.id === cryptoId);
    const target_price = validPrice(priceStr);

    if (!crypto || !operator || validPrice(priceStr) === null) {
        showNotification('Preencha os dados do alerta. O preço-alvo precisa ser maior que zero.', 'error');
        return;
    }
    if (!loggedIn && !allowedForGuest(crypto.id)) {
        showNotification('Sem login, só é possível criar alertas para BTC.', 'error');
        return;
    }

    const payload = {
        id: uuid(),
        user_id: state.auth.user?.id || null,
        crypto_id: crypto.id,
        crypto_symbol: crypto.symbol,
        operator,
        target_price,
        enabled,
        note,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
    };

    let savedRemote = false;
    if (loggedIn && supabase) {
        const { error } = await supabase.from('alerts').insert({
            user_id: state.auth.user.id,
            crypto_id: payload.crypto_id,
            crypto_symbol: payload.crypto_symbol,
            operator: payload.operator,
            target_price: payload.target_price,
            enabled: payload.enabled,
            note: payload.note,
            updated_at: payload.updated_at
        });
        if (error) {
            console.error('Falha ao salvar alerta:', error);
            showNotification(
                error?.code === 'PGRST205'
                    ? 'Supabase: tabela alerts não existe. Execute supabase/schema.sql no SQL Editor e recarregue.'
                    : 'Não foi possível salvar o alerta na sua conta. Tente de novo.',
                'error'
            );
            return;
        }
        savedRemote = true;
    } else if (loggedIn) {
        showNotification('Não foi possível salvar o alerta na sua conta. Tente de novo.', 'error');
        return;
    }

    if (!savedRemote) {
        const current = readLocalAlerts();
        current.unshift(payload);
        writeLocalAlerts(current);
    }

    closeAlertModal();
    showNotification(savedRemote ? 'Alerta criado.' : 'Alerta criado neste navegador.', 'success');
    await refreshAlerts();
    checkAlertsNow();
}

async function deleteAlert(id) {
    await ensureAuthReady();
    const loggedIn = isLoggedIn();
    const supabase = getSupabaseClient();

    let deletedRemote = false;
    if (loggedIn && supabase) {
        const { error } = await supabase.from('alerts').delete().eq('id', id);
        if (error) {
            showNotification('Não foi possível excluir o alerta. Tente de novo.', 'error');
            return;
        }
        deletedRemote = true;
    } else if (loggedIn) {
        showNotification('Não foi possível excluir o alerta. Tente de novo.', 'error');
        return;
    }

    if (!deletedRemote) {
        const next = readLocalAlerts().filter(a => String(a.id) !== String(id));
        writeLocalAlerts(next);
    }

    showNotification('Alerta excluído.', 'success');
    await refreshAlerts();
}

async function toggleAlert(id) {
    await ensureAuthReady();
    const loggedIn = isLoggedIn();
    const supabase = getSupabaseClient();

    const alert = state.alerts.find(a => String(a.id) === String(id));
    if (!alert) return;

    const nextEnabled = !(alert.enabled !== false);
    // Reativar limpa a data do disparo anterior.
    const patch = nextEnabled ? { enabled: true, last_triggered_at: null } : { enabled: false };
    let updatedRemote = false;
    if (loggedIn && supabase) {
        const { error } = await supabase
            .from('alerts')
            .update({ ...patch, updated_at: new Date().toISOString() })
            .eq('id', id);
        if (error) {
            showNotification('Não foi possível atualizar o alerta. Tente de novo.', 'error');
            return;
        }
        updatedRemote = true;
    } else if (loggedIn) {
        showNotification('Não foi possível atualizar o alerta. Tente de novo.', 'error');
        return;
    }

    if (!updatedRemote) {
        const current = readLocalAlerts();
        const idx = current.findIndex(a => String(a.id) === String(id));
        if (idx >= 0) {
            current[idx] = { ...current[idx], ...patch, updated_at: new Date().toISOString() };
            writeLocalAlerts(current);
        }
    }

    await refreshAlerts();
    if (nextEnabled) checkAlertsNow();
}

/* ---------- checagem de preço (painel aberto, sem backend) ---------- */

async function fetchSpotPrice(binanceSymbol) {
    const bases = [CONFIG.apis.binance, 'https://data-api.binance.vision/api/v3'];
    const urls = bases.map((b) => `${b}/ticker/price?symbol=${encodeURIComponent(binanceSymbol)}`);
    const data = await fetchData(urls, null, 0, { timeoutMs: 8000 });
    return data?.price ?? null;
}

/** Disparo único: grava enabled=false + last_triggered_at; true só se ESTA chamada gravou (evita duplicar entre abas). */
async function claimTrigger(alert) {
    const now = new Date().toISOString();
    const supabase = getSupabaseClient();
    if (isLoggedIn()) {
        if (!supabase) return false;
        const { data, error } = await supabase
            .from('alerts')
            .update({ enabled: false, last_triggered_at: now, updated_at: now })
            .eq('id', alert.id)
            .eq('enabled', true)
            .select('id');
        return !error && Array.isArray(data) && data.length > 0;
    }
    const current = readLocalAlerts();
    const idx = current.findIndex((a) => String(a.id) === String(alert.id));
    if (idx < 0 || current[idx].enabled === false) return false;
    current[idx] = { ...current[idx], enabled: false, last_triggered_at: now, updated_at: now };
    writeLocalAlerts(current);
    return true;
}

function notifyTriggered(alert, price) {
    const message = triggerMessage(alert, price);
    showNotification(message, 'success'); // aviso na tela sempre
    try {
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            new Notification('Alerta de preço', { body: message });
        }
    } catch {
        /* alguns celulares lançam erro em new Notification */
    }
}

let checking = false;
let watcherTimer = null;

export async function checkAlertsNow() {
    if (checking) return 0;
    checking = true;
    try {
        await ensureAuthReady();
        const fired = await runCheck({
            alerts: state.alerts,
            getPrice: fetchSpotPrice,
            binanceSymbol: (id) => CONFIG.cryptos.find((c) => c.id === id)?.binanceSymbol,
            claim: claimTrigger,
            notify: notifyTriggered
        });
        if (fired) await refreshAlerts();
        return fired;
    } catch (error) {
        console.warn('Checagem de alertas falhou:', error);
        return 0;
    } finally {
        checking = false;
    }
}

export function startAlertWatcher() {
    if (watcherTimer) return;
    watcherTimer = setInterval(checkAlertsNow, CHECK_INTERVAL_MS);
    checkAlertsNow();
}

export function wireAlertsUI() {
    const createBtn = document.getElementById('create-alert-btn');
    const closeBtn = document.getElementById('close-alert-btn');
    const form = document.getElementById('alert-form');
    const list = document.getElementById('alerts-list');

    if (createBtn) createBtn.addEventListener('click', async () => {
        await ensureAuthReady();
        if (!isLoggedIn()) {
            showNotification('Sem login, só é possível criar alertas para BTC, salvos neste navegador.', 'info');
        }
        openAlertModal();
    });
    startAlertWatcher();

    if (closeBtn) closeBtn.addEventListener('click', () => closeAlertModal());

    if (form) form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (document.getElementById('alert-enabled')?.checked) requestNotifyPermission();
        await createAlertFromForm();
    });

    if (list) {
        list.addEventListener('click', async (e) => {
            const target = e.target;
            if (!(target instanceof HTMLElement)) return;

            const delId = target.getAttribute('data-alert-delete');
            const toggleId = target.getAttribute('data-alert-toggle');
            if (delId) await deleteAlert(delId);
            if (toggleId) await toggleAlert(toggleId);
        });
    }
}
