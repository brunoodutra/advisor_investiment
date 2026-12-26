import { initAssetLayout } from './assetLayout.js';
import { CONFIG } from './config.js';
import { state } from './state.js';
import { normalizeUpdateIntervalMs } from './utils.js';
import { fetchCryptoData, fetchFearGreedIndex, fetchGlobalData, fetchMarketExitData } from './api.js';
import { renderCryptoCards, showPage, toggleTheme, toggleViewMode, preloadRecommendations, showCryptoDetail, showNotification, renderBookVerdict } from './ui.js';
import { changeCrypto, changeTimeframe, home_dashboard, loadLightweightChart, openSettings, resetSettings, saveSettings, toggleRuler, showRulerInfo, clearRuler } from './chart.js';
import { renderMarketExitCard, showMarketExitPage } from './marketExit.js';
import { toggleMAPanel, applyMASettings, clearAllMA, handlePeriodCheckboxChange, updateMAToggleButtonState, toggleMovingAverages, toggleFibonacci, toggleRSI, toggleMACD } from './indicatorControls.js';
import { initAuth, wireAuthUI, requireAuthThenNavigate, goToLogin } from './auth.js';
import { loadUserSettings } from './userSettings.js';
import { refreshAlerts, wireAlertsUI } from './alerts.js';
import { initAIChat } from './chat.js';
import { renderTradeBotCard, showTradeBotPage } from './tradebot/index.js';
import { canUseTradeBot } from './tradebot/access.js';

let userSettingsSchemaNotified = false;

document.addEventListener('DOMContentLoaded', function() {
    loadSettingsFromStorage();
    wireDashboardChrome();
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
    await Promise.race([initAuth(), new Promise((resolve) => setTimeout(resolve, 4000))]);
    wireAuthUI();
    wireDemoUnlockUI();
    updateDemoLockUI();

    bootDashboardSurfaces();

    window.addEventListener('auth:changed', async () => {
        await hydrateSettingsFromUser();
        await refreshAlerts();
        updateDemoLockUI();
        fetchCryptoData();
    });

    await hydrateSettingsFromUser();
    await refreshAlerts();
    wireAlertsUI();
    initAIChat();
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

    // Add event listeners
    document.getElementById('nav-dashboard').addEventListener('click', () => home_dashboard());
    document.getElementById('nav-trade-bot').addEventListener('click', () => {
        if (!canUseTradeBot(state.auth?.user)) return goToLogin('dashboard');
        showTradeBotPage();
    });
    document.getElementById('nav-portfolio').addEventListener('click', () => requireAuthThenNavigate('portfolio'));
    document.getElementById('nav-alerts').addEventListener('click', async () => {
        showPage('alerts');
        if (!state.auth?.user) {
            showNotification('Você não está logado: alertas serão salvos localmente.', 'info');
            await refreshAlerts();
        }
    });
    document.getElementById('investmentProfile').addEventListener('change', (e) => updateProfile(e.target.value));
    document.getElementById('open-settings-btn').addEventListener('click', () => openSettings());
    document.getElementById('theme-toggle-btn').addEventListener('click', () => toggleTheme());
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

    initMobileNav();
}

/* ==========================================================
   Mobile Nav — Drawer Toggle + Espelhamento de Eventos
   (botões mobile disparam o correspondente desktop)
   ========================================================== */
function initMobileNav() {
    const toggleBtn = document.getElementById('mobile-nav-toggle');
    const drawer = document.getElementById('mobile-nav-drawer');

    function syncToggleIcon() {
        if (!toggleBtn) return;
        const icon = toggleBtn.querySelector('i');
        const open = drawer && !drawer.hidden && !drawer.classList.contains('hidden');
        toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        toggleBtn.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
        if (icon) icon.className = open ? 'fas fa-times' : 'fas fa-bars';
    }

    function closeDrawer() {
        if (drawer) {
            drawer.classList.add('hidden');
            drawer.hidden = true;
        }
        syncToggleIcon();
    }

    function openDrawer() {
        if (drawer) {
            drawer.classList.remove('hidden');
            drawer.hidden = false;
        }
        syncToggleIcon();
    }

    if (toggleBtn && drawer) {
        toggleBtn.addEventListener('click', () => {
            const isOpen = !drawer.hidden && !drawer.classList.contains('hidden');
            if (isOpen) closeDrawer();
            else openDrawer();
        });
    }

    // Mapa de id mobile → id desktop
    const mirrorPairs = [
        ['nav-dashboard-mobile',          'nav-dashboard'],
        ['nav-trade-bot-mobile',          'nav-trade-bot'],
        ['nav-portfolio-mobile',          'nav-portfolio'],
        ['nav-alerts-mobile',             'nav-alerts'],
        ['open-ai-chat-btn-mobile',       'open-ai-chat-btn'],
        ['open-settings-btn-mobile',      'open-settings-btn'],
        ['theme-toggle-btn-mobile',       'theme-toggle-btn'],
        ['auth-login-btn-mobile',         'auth-login-btn'],
        ['auth-logout-btn-mobile',        'auth-logout-btn'],
    ];
    mirrorPairs.forEach(([mobileId, desktopId]) => {
        const mob = document.getElementById(mobileId);
        const desk = document.getElementById(desktopId);
        if (mob && desk) {
            mob.addEventListener('click', (e) => {
                e.preventDefault();
                desk.click();
                closeDrawer();
            });
        }
    });

    // Sincronizar select de perfil (mobile ↔ desktop) bidirecionalmente
    const deskProfile = document.getElementById('investmentProfile');
    const mobProfile  = document.getElementById('investmentProfile-mobile');
    if (deskProfile && mobProfile) {
        mobProfile.value = deskProfile.value;
        deskProfile.addEventListener('change', () => { mobProfile.value = deskProfile.value; });
        mobProfile.addEventListener('change',  () => { deskProfile.value = mobProfile.value; deskProfile.dispatchEvent(new Event('change')); });
    }

    // Sincronizar o contador de alertas do mobile com o desktop
    const syncAlertBadge = () => {
        const deskBadge = document.getElementById('alert-count');
        const mobBadge  = document.getElementById('alert-count-mobile');
        if (!deskBadge || !mobBadge) return;
        mobBadge.style.display = deskBadge.style.display;
        mobBadge.textContent   = deskBadge.textContent;
    };
    const observer = new MutationObserver(syncAlertBadge);
    const deskBadge = document.getElementById('alert-count');
    if (deskBadge) observer.observe(deskBadge, { attributes: true, childList: true, subtree: false, attributeFilter: ['style', 'id'] });
    syncAlertBadge();

    // Fechar drawer ao redimensionar para desktop (lg)
    window.addEventListener('resize', () => {
        if (window.innerWidth >= 1024) closeDrawer();
    });
}

function updateDemoLockUI() {
    const banner = document.getElementById('demo-lock-banner');
    if (!banner) return;
    const loggedIn = Boolean(state.auth?.user);
    banner.style.display = loggedIn ? 'none' : 'block';
    // Trade Bot é do operador: não aparece para quem não está logado.
    ['nav-trade-bot', 'nav-trade-bot-mobile', 'trade-bot-card-container'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.style.display = canUseTradeBot(state.auth?.user) ? '' : 'none';
    });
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
            const profileSelect = document.getElementById('investmentProfile');
            if (profileSelect) profileSelect.value = state.settings.profile;
            document.querySelectorAll('[data-timeframe]').forEach(btn => btn.classList.remove('active'));
            document.querySelector(`[data-timeframe="${state.settings.timeframe}"]`)?.classList.add('active');
        }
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
        if (!document.hidden && state.currentPage === 'dashboard') renderTradeBotCardComponent();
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

function showCreateAlert() {
    // TODO: Implement this function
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

    await renderTradeBotCard(container);

    const card = container.querySelector('.tradebot-card');
    if (card) {
        card.addEventListener('click', () => {
            showTradeBotPage();
        });
    }
}
