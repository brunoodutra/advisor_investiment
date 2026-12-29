import { initAssetLayout } from './assetLayout.js';
import { initAssetLayoutEditor } from './assetLayoutEditor.js';
import { CONFIG } from './config.js';
import { state } from './state.js';
import { normalizeUpdateIntervalMs } from './utils.js';
import { fetchCryptoData, fetchFearGreedIndex, fetchGlobalData, fetchMarketExitData } from './api.js';
import { renderCryptoCards, showPage, toggleViewMode, preloadRecommendations, showCryptoDetail, showNotification, renderBookVerdict, loadCryptoRecommendation } from './ui.js';
import { changeCrypto, changeTimeframe, home_dashboard, loadLightweightChart, openSettings, resetSettings, saveSettings, toggleRuler, showRulerInfo, clearRuler } from './chart.js';
import { renderMarketExitCard, showMarketExitPage } from './marketExit.js';
import { toggleMAPanel, applyMASettings, clearAllMA, handlePeriodCheckboxChange, updateMAToggleButtonState, toggleMovingAverages, toggleFibonacci, toggleRSI, toggleMACD } from './indicatorControls.js';
import { initAuth, wireAuthUI, goToLogin, login, logout, getSupabaseClient } from './auth.js';
import { loadUserSettings, saveUserSettings } from './userSettings.js';
import { refreshAlerts, wireAlertsUI } from './alerts.js';
import { initAIChat, openAIChat } from './chat.js';
import { renderTradeBotCard, showTradeBotPage } from './tradebot/index.js';
import { canUseTradeBot } from './tradebot/access.js';
import { createShell } from './shell.js';
import { initTheme, toggleTheme } from './theme.js';
import { initRiskSelects, onRiskProfileChange, setRiskProfile } from './riskProfile.js';
import { navIdForPage } from './navItems.js';
import { initTour } from './tour/index.js';

let shell = null;
let authResolved = false;
let settingsHydrated = false;

let userSettingsSchemaNotified = false;

document.addEventListener('DOMContentLoaded', function() {
    initTheme();
    loadSettingsFromStorage();
    initRiskSelects();
    setRiskProfile(state.settings.profile, { persist: false, notify: false });
    wireDashboardChrome();
    initShell();
    // Sessão primeiro: evita piscar o modo demonstração (só BTC) para quem já está logado.
    void bootSessionLayer();
});

function bootDashboardSurfaces() {
    renderBookVerdict();
    renderMarketExitCardComponent();
    renderTradeBotCardComponent();

    fetchCryptoData();
    fetchMarketExitData().then(() => {
        const container = document.getElementById('market-exit-card-container');
        if (container && state.marketExitData) renderMarketExitCard(container);
    }).catch(() => {/* noop */});

    if (typeof preloadRecommendations === 'function') {
        try { preloadRecommendations(); } catch (e) { /* noop */ }
    }

    fetchGlobalData();
    fetchFearGreedIndex();

    setDataIntervals();
    window.addEventListener('settings:changed', () => {
        setDataIntervals();
    });
}

async function bootSessionLayer() {
    // A sessão vem do armazenamento local (rápido); o limite evita travar a tela se a rede falhar.
    await Promise.race([initAuth({ onResumePage: resumePage }), new Promise((resolve) => setTimeout(resolve, 4000))]);
    authResolved = true;
    shell?.render();
    wireAuthUI();
    wireDemoUnlockUI();
    updateDemoLockUI();

    bootDashboardSurfaces();

    window.addEventListener('plan:changed', () => {
        shell?.render();
        updateDemoLockUI();
        renderTradeBotCardComponent();
    });

    window.addEventListener('auth:changed', async () => {
        shell?.render();
        await hydrateSettingsFromUser();
        await refreshAlerts();
        updateDemoLockUI();
        fetchCryptoData();
    });

    await hydrateSettingsFromUser();
    await refreshAlerts();
    wireAlertsUI();
    initAIChat();
    initTour({
        getContext: () => ({ ...planCtx(), page: state.currentPage }),
        goToPage: (page) => (page === 'crypto' ? showCryptoDetail('bitcoin') : home_dashboard()),
        sheet: shell?.sheet,
        getClient: getSupabaseClient
    });
}

function wireDashboardChrome() {
    const defaultTimeframeBtn = document.querySelector(`[data-timeframe="${state.settings.timeframe}"]`);
    if (defaultTimeframeBtn) {
        defaultTimeframeBtn.classList.add('active');
    }

    console.log('Dashboard initialized with settings:', state.settings);

window.changeCrypto = changeCrypto;
window.changeTimeframe = changeTimeframe;
window.home_dashboard = home_dashboard;
window.openSettings = openSettings;
window.resetSettings = resetSettings;
window.saveSettings = saveSettings;
window.toggleRuler = toggleRuler;
window.showCryptoDetail = showCryptoDetail;
initAssetLayout();
initAssetLayoutEditor();
window.showRulerInfo = showRulerInfo;
window.clearRuler = clearRuler;
window.showMarketExitPage = showMarketExitPage;
window.showTradeBotPage = showTradeBotPage;
window.toggleMAPanel = toggleMAPanel;
window.applyMASettings = applyMASettings;
window.clearAllMA = clearAllMA;
window.handlePeriodCheckboxChange = handlePeriodCheckboxChange;
window.updateMAToggleButtonState = updateMAToggleButtonState;
window.toggleMovingAverages = toggleMovingAverages;
window.toggleFibonacci = toggleFibonacci;
window.toggleRSI = toggleRSI;
window.toggleMACD = toggleMACD;

// Debug: Verificar se as funções estão disponíveis globalmente
console.log('🔧 Functions available globally:', {
    home_dashboard: typeof window.home_dashboard,
    toggleRuler: typeof window.toggleRuler,
    showCryptoDetail: typeof window.showCryptoDetail,
    showRulerInfo: typeof window.showRulerInfo,
    clearRuler: typeof window.clearRuler,
    showMarketExitPage: typeof window.showMarketExitPage,
    toggleMAPanel: typeof window.toggleMAPanel,
    applyMASettings: typeof window.applyMASettings,
    clearAllMA: typeof window.clearAllMA,
    toggleMovingAverages: typeof window.toggleMovingAverages,
    toggleFibonacci: typeof window.toggleFibonacci,
    toggleRSI: typeof window.toggleRSI,
    toggleMACD: typeof window.toggleMACD,
});

    // Eventos dos itens do menu ficam em shell.js (delegação); aqui só o que é da página.
    document.getElementById('view-toggle-btn').addEventListener('click', () => toggleViewMode());
    document.getElementById('back-to-dashboard-btn').addEventListener('click', () => showPage('dashboard'));
    document.getElementById('crypto-selector').addEventListener('change', (e) => changeCrypto(e.target.value));
    document.getElementById('ruler-btn').addEventListener('click', () => toggleRuler());
    document.getElementById('timeframe-buttons').addEventListener('click', (e) => {
        if (e.target.dataset.timeframe) {
            changeTimeframe(e.target.dataset.timeframe);
        }
    });
    document.getElementById('close-settings-btn').addEventListener('click', () => closeSettings());
    document.getElementById('save-settings-btn').addEventListener('click', () => saveSettings());
    document.getElementById('reset-settings-btn').addEventListener('click', () => resetSettings());
}

const planCtx = () => ({ user: state.auth?.user, plan: state.auth?.plan });

/** Navegação única: menu, barra inferior, folha, logo e retorno do login passam por aqui. */
async function navigateTo(id) {
    if (id === 'chat-ia') return openAIChat();
    if (state.currentPage === 'crypto' && id !== 'dashboard') home_dashboard(); // para o auto-update do gráfico e a régua
    switch (id) {
        case 'market-exit':
            return showMarketExitPage();
        case 'alerts':
            showPage('alerts');
            if (!state.auth?.user) {
                showNotification('Sem login, só é possível criar alertas para BTC, salvos neste navegador.', 'info');
                await refreshAlerts();
            }
            return undefined;
        case 'trade-bot':
            if (!canUseTradeBot(state.auth?.user, state.auth?.plan)) return home_dashboard();
            return showTradeBotPage();
        default:
            return home_dashboard();
    }
}

/** Página guardada antes do login -> item de menu (página desconhecida ou oculta cai no Mercado). */
function resumePage(page) {
    const id = navIdForPage(page);
    void navigateTo(id && id !== 'crypto' && id !== 'portfolio' ? id : 'dashboard');
}

function handleShellAction(action) {
    switch (action) {
        case 'settings': return openSettings();
        case 'theme': return toggleTheme();
        case 'tour': return window.dispatchEvent(new CustomEvent('cdp:tour-restart'));
        case 'login': return login();
        case 'signup': return login('signup');
        case 'logout': return logout();
        default: return undefined;
    }
}

function initShell() {
    shell = createShell({
        getContext: () => ({ ...planCtx(), ready: authResolved, page: state.currentPage }),
        onNavigate: (id) => void navigateTo(id),
        onAction: handleShellAction
    });
    document.getElementById('brand-link')?.addEventListener('click', (e) => {
        e.preventDefault();
        void navigateTo('dashboard');
    });
    onRiskProfileChange((profile, { persist }) => {
        // Só grava no servidor depois de hidratar, senão as configurações locais atropelam as remotas.
        if (persist && state.auth?.user && settingsHydrated) {
            saveUserSettings(state.settings).catch((error) => console.error('Falha ao salvar o perfil de risco:', error));
        }
        updateProfile(profile);
    });
    shell.render();
}

function updateDemoLockUI() {
    const banner = document.getElementById('demo-lock-banner');
    if (banner) banner.style.display = state.auth?.user ? 'none' : 'block';
    // Trade Bot: premium/owner. O menu já nem desenha o item; aqui o card da home e a página.
    const allowed = canUseTradeBot(state.auth?.user, state.auth?.plan);
    const card = document.getElementById('trade-bot-card-container');
    if (card) card.style.display = allowed ? '' : 'none';
    if (!allowed && state.currentPage === 'trade-bot') home_dashboard();
}

function wireDemoUnlockUI() {
    const btn = document.getElementById('demo-unlock-btn');
    if (!btn) return;
    btn.addEventListener('click', () => {
        goToLogin('dashboard');
    });
}

function loadSettingsFromStorage() {
    const saved = localStorage.getItem('cryptoDashboardSettings');
    if (saved) {
        try {
            const settings = JSON.parse(saved);
            state.settings = { ...state.settings, ...settings };
            state.settings.updateInterval = normalizeUpdateIntervalMs(state.settings.updateInterval);
            state.investmentProfile = state.settings.profile;
        } catch (error) {
            console.error('Error loading settings from storage:', error);
        }
    }
}

async function hydrateSettingsFromUser() {
    try {
        const loaded = await loadUserSettings();
        if (loaded) {
            state.settings.updateInterval = normalizeUpdateIntervalMs(state.settings.updateInterval);
            localStorage.setItem('cryptoDashboardSettings', JSON.stringify(state.settings));
            setRiskProfile(state.settings.profile, { persist: false, notify: false });
            document.querySelectorAll('[data-timeframe]').forEach(btn => btn.classList.remove('active'));
            document.querySelector(`[data-timeframe="${state.settings.timeframe}"]`)?.classList.add('active');
        }
        settingsHydrated = true;
    } catch (error) {
        console.error('Falha ao carregar configurações do usuário:', error);
        if (!userSettingsSchemaNotified && error?.code === 'PGRST205') {
            userSettingsSchemaNotified = true;
            showNotification('Supabase: tabela user_settings não existe. Execute supabase/schema.sql no SQL Editor e recarregue.', 'error');
        }
    }
}

let dataIntervals = [];

function setDataIntervals() {
    clearAllIntervals();
    const priceInterval = normalizeUpdateIntervalMs(state.settings.updateInterval);
    state.settings.updateInterval = priceInterval;
    dataIntervals.push(setInterval(fetchCryptoData, priceInterval));
    dataIntervals.push(setInterval(fetchFearGreedIndex, CONFIG.updateIntervals.fearGreed));
    dataIntervals.push(setInterval(fetchGlobalData, CONFIG.updateIntervals.global));
    dataIntervals.push(setInterval(fetchMarketExitData, CONFIG.updateIntervals.marketExit || 300000)); // 5 minutos default
    dataIntervals.push(setInterval(() => {
        // A tela do bot se atualiza sozinha (tradebot/app.js); aqui só o card da home.
        if (!document.hidden && state.currentPage === 'dashboard' && canUseTradeBot(state.auth?.user, state.auth?.plan)) renderTradeBotCardComponent();
    }, 30000));
}

function clearAllIntervals() {
    dataIntervals.forEach(interval => clearInterval(interval));
    dataIntervals = [];
}

function updateProfile(profile) {
    state.investmentProfile = profile;
    
    // Refresh recommendations if on crypto page
    if (state.currentPage === 'crypto' && state.currentCrypto) {
        loadCryptoRecommendation(state.currentCrypto);
        //Load LightweightChart (now default)
        loadLightweightChart(state.currentCrypto);
    }
    
    // Refresh dashboard recommendations
    if (state.currentPage === 'dashboard') {
        fetchCryptoData();
    }
}

function closeSettings() {
    const modal = document.getElementById("settings-modal");
    if (modal) {
        modal.classList.add("hidden");
        modal.style.display = "none";
    }
}

// Market Exit Card Component
// Agora SINCRONA: só desenha dados. Request é responsabilidade de fetchMarketExitData().
function renderMarketExitCardComponent() {
    const container = document.getElementById('market-exit-card-container');
    if (!container) return;

    // Render (sincrono) — se dados ainda não estiverem prontos, mostra skeleton.
    renderMarketExitCard(container);

    // Click delegado no container (vale tanto para skeleton quanto para o card pronto)
    container.addEventListener('click', () => {
        showMarketExitPage();
    });
}

async function renderTradeBotCardComponent() {
    const container = document.getElementById('trade-bot-card-container');
    if (!container) return;
    if (!canUseTradeBot(state.auth?.user, state.auth?.plan)) {
        container.textContent = '';
        return;
    }

    await renderTradeBotCard(container);

    const card = container.querySelector('.tradebot-card');
    if (card) {
        card.addEventListener('click', () => {
            showTradeBotPage();
        });
    }
}
