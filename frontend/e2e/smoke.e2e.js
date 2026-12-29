import { test, expect } from '@playwright/test';

test('landing carrega', async ({ page }) => {
    const res = await page.goto('/', { waitUntil: 'domcontentloaded' });
    expect(res.ok()).toBeTruthy();
    await expect(page.locator('body')).toBeVisible();
    await expect(page).toHaveTitle(/.+/);
});

test('/login renderiza', async ({ page }) => {
    const res = await page.goto('/login/', { waitUntil: 'domcontentloaded' });
    expect(res.ok()).toBeTruthy();
    await expect(page.locator('input[type="email"]').first()).toBeVisible();
});

test('dashboard sem login mostra convite ao chat', async ({ page }) => {
    // Sem Supabase real: nenhuma sessão, o chat deve convidar a criar conta.
    await page.route('**/*supabase.co/**', (r) => r.abort());
    await page.route('**/api/**', (r) => r.fulfill({ status: 401, contentType: 'application/json', body: '{}' }));
    await page.goto('/dashboard/', { waitUntil: 'domcontentloaded' });
    await page.locator('#open-ai-chat-chart-btn').first().dispatchEvent('click');
    await expect(page.locator('#ai-chat-gate')).toBeVisible();
    await expect(page.locator('#ai-chat-gate-signup')).toBeVisible();
});
