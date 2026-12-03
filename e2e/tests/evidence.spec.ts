import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { credentialsFor } from '../lib/target'

test('Evidencias · un conflicto de guardado conserva mi edición @es', async ({ page, baseURL }) => {
  const local = baseURL && ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(baseURL).hostname)
  test.skip(!local, 'Requiere una base local desechable con una cuenta sintética')
  const credentials = credentialsFor('USER')
  test.skip(!credentials, 'Faltan E2E_USER_EMAIL y E2E_USER_PASSWORD de la cuenta sintética local')

  await page.addInitScript(() => localStorage.setItem('elv_lang', 'es'))
  await page.goto('/login')
  await page.locator('input[type=email]').fill(credentials!.email)
  await page.locator('input[type=password]').fill(credentials!.password)
  await page.locator('button[type=submit]').click()
  await page.waitForURL('**/app/**')
  const token = await page.evaluate(() => localStorage.getItem('elevation_token'))
  expect(token).toBeTruthy()
  const headers = { Authorization: `Bearer ${token}` }
  const requestId = randomUUID()
  const ids: number[] = []

  async function createDraft(title: string, id: string) {
    const response = await page.request.post('/api/evidence', {
      headers,
      data: { payload: { title, situation: 'Situación sintética' }, status: 'draft', requestId: id },
    })
    expect(response.status()).toBe(201)
    const created = await response.json() as { id: number }
    ids.push(created.id)
    return created.id
  }

  try {
    await createDraft('Otra evidencia sintética', requestId)
    const editedId = await createDraft('Borrador sintético original', randomUUID())
    await page.goto(`/app/evidence/${editedId}/edit`)
    const title = page.getByRole('textbox', { name: /^Título/ })
    await expect(title).toHaveValue('Borrador sintético original')
    await title.fill('Edición sintética pendiente')
    await page.route(`**/api/evidence/${editedId}`, async route => {
      await route.continue({ postData: JSON.stringify({ ...route.request().postDataJSON(), requestId }) })
    }, { times: 1 })

    const save = page.getByRole('button', { name: 'Guardar borrador' })
    await save.click()
    await expect(page.getByText('No pudimos guardar esta edición. Tus cambios se conservaron. Vuelve a guardar.')).toBeVisible()
    await expect(title).toHaveValue('Edición sintética pendiente')
    await expect(page.getByRole('heading', { name: 'Borrador guardado' })).toHaveCount(0)

    await save.click()
    await expect(page.getByRole('heading', { name: 'Borrador guardado' })).toBeFocused()
    await page.goto(`/app/evidence/${editedId}/edit`)
    await expect(title).toHaveValue('Edición sintética pendiente')
  } finally {
    for (const id of ids) await page.request.delete(`/api/evidence/${id}`, { headers })
  }
})
