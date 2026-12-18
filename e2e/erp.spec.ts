import { test, expect } from '@playwright/test'

test.describe('Graylite ERP Core Flows (Mock API)', () => {
  test('login, sidebar search/shortcut, browser list, and create new document with grid line', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/login')

    // 1. Login
    await page.getByRole('button', { name: 'Sign In' }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByText('Welcome back, Administrator')).toBeVisible()

    // 2. Sidebar shortcut search (SO -> Enter navigates to /b/128)
    const searchInput = page.getByLabel('Search menu')
    await searchInput.fill('SO')
    await searchInput.press('Enter')
    await expect(page).toHaveURL(/\/b\/128$/)

    // 3. Browser renders table by default on desktop with formatted date, badge, empty-title fallback, and money
    await expect(page.getByText('New entry #225')).toBeVisible()
    await expect(page.getByText('29-03-2026')).toBeVisible()
    await expect(page.getByText('840,000.00')).toBeVisible()

    // 4. Add new document -> pick customer -> add grid row -> pick item -> save
    await page.getByRole('button', { name: 'Add New' }).click()
    await expect(page).toHaveURL(/\/f\/129\/new$/)

    await page.getByRole('button', { name: 'Add Row' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Pick' }).click()
    await page.getByText('ITEM-01').click()

    const qtyInput = page.locator('#row-col-trans_qty')
    await qtyInput.fill('2')
    await page.getByRole('button', { name: 'Done' }).click()

    // Verify computed total updated (2 * 55,000 = 110,000.00)
    await expect(page.locator('#field-doc_total')).toHaveValue('110,000.00')

    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page).toHaveURL(/\/f\/129\/\d+$/)
    await expect(page.getByText(/SO-2026-\d+/)).toBeVisible()
  })

  test('desktop sidebar Ctrl+B rail collapse and mobile drawer without horizontal scroll', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/login')
    await page.getByRole('button', { name: 'Sign In' }).click()
    await expect(page).toHaveURL(/\/$/)

    // Ctrl+B collapses to icon rail
    await page.keyboard.press('Control+b')
    await expect(page.getByRole('button', { name: 'Sales' })).toBeVisible()

    // Clicking rail icon expands sidebar
    await page.getByRole('button', { name: 'Sales' }).click()
    await expect(page.getByLabel('Search menu')).toBeVisible()

    // Mobile viewport (360px): no horizontal scroll and drawer opens/closes
    await page.setViewportSize({ width: 360, height: 640 })
    await page.goto('/b/128')
    await expect(page.getByText('New entry #225')).toBeVisible()

    const hasHorizontalScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    )
    expect(hasHorizontalScroll).toBe(false)

    await page.getByRole('button', { name: 'Open menu' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
  })

  test('read-only browser hides Add button and keeps rows non-navigable', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/login')
    await page.getByRole('button', { name: 'Sign In' }).click()

    await page.goto('/b/900')
    await expect(page.getByText('Sales Summary (Read Only)')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Add New' })).toBeHidden()

    await page.locator('article[data-row-key="225"]').click()
    await expect(page).toHaveURL(/\/b\/900$/)
  })
})
