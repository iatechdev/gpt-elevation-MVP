import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { credentialsFor } from '../lib/target'

const copy = {
  es: {
    goal: 'Tu objetivo profesional', saveGoal: 'Guardar objetivo', saved: 'Objetivo guardado.',
    loadFailed: 'No pudimos cargar tu objetivo. Intenta de nuevo.', retry: 'Reintentar',
    failed: 'No pudimos guardar tu objetivo. Tu texto sigue aquí.',
    conflict: 'Hay una versión más reciente de tus datos. Compara con el objetivo guardado antes de continuar.',
    compare: 'Consultar objetivo guardado', current: 'Objetivo guardado en este momento',
    add: 'Nueva evidencia', saveDraft: 'Guardar borrador', draftSaved: 'Borrador guardado',
    edit: 'Editar', review: 'Revisar para confirmar', reviewed: 'He revisado esta evidencia.',
    confirm: 'Confirmar evidencia', confirmed: 'Evidencia confirmada', unknown: 'No lo conozco',
    menu: 'Menú de usuario', signOut: 'Cerrar sesión', remove: 'Borrar',
    dialog: '¿Borrar esta evidencia?', cancel: 'Cancelar', removeYes: 'Sí, borrar', removed: 'Evidencia borrada.',
  },
  en: {
    goal: 'Your career goal', saveGoal: 'Save goal', saved: 'Goal saved.',
    loadFailed: 'We could not load your goal. Try again.', retry: 'Retry',
    failed: 'We could not save your goal. Your text is still here.',
    conflict: 'A newer version of your information is available. Compare it with the saved goal before continuing.',
    compare: 'Check saved goal', current: 'Currently saved goal',
    add: 'New evidence', saveDraft: 'Save draft', draftSaved: 'Draft saved',
    edit: 'Edit', review: 'Review before confirming', reviewed: 'I have reviewed this evidence.',
    confirm: 'Confirm evidence', confirmed: 'Evidence confirmed', unknown: 'I do not know it',
    menu: 'Menu', signOut: 'Sign out', remove: 'Delete',
    dialog: 'Delete this evidence?', cancel: 'Cancel', removeYes: 'Yes, delete', removed: 'Evidence deleted.',
  },
}

async function login(page: Page, email: string, password: string) {
  await page.goto('/login')
  await page.locator('input[type=email]').fill(email)
  await page.locator('input[type=password]').fill(password)
  await page.locator('button[type=submit]').click()
  await page.waitForURL('**/app/**')
}

async function authorization(page: Page) {
  const token = await page.evaluate(() => localStorage.getItem('elevation_token'))
  expect(token).toBeTruthy()
  return { Authorization: `Bearer ${token}` }
}

test('PIL-02 · guardar el objetivo y retomar, confirmar y borrar una evidencia', async ({ page, baseURL }, info) => {
  const local = baseURL && ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(baseURL).hostname)
  test.skip(!local, 'Requiere un entorno local desechable')
  const lang = info.project.name === 'movil' ? 'en' : 'es'
  const mobileEmail = process.env.E2E_PILOT_MOBILE_EMAIL
  const mobilePassword = process.env.E2E_PILOT_MOBILE_PASSWORD
  const credentials = lang === 'es' ? credentialsFor('USER')
    : mobileEmail && mobilePassword ? { email: mobileEmail, password: mobilePassword } : null
  test.skip(!credentials, 'Configura una cuenta local desechable distinta por proyecto: E2E_USER_* en escritorio y E2E_PILOT_MOBILE_* en móvil')
  const c = copy[lang]
  await page.addInitScript(language => localStorage.setItem('elv_lang', language), lang)
  await login(page, credentials!.email, credentials!.password)
  let headers = await authorization(page)
  const readContext = async () => {
    const response = await page.request.get('/api/user/context', { headers })
    expect(response.status()).toBe(200)
    return response.json()
  }
  const putContext = async (snapshot: Awaited<ReturnType<typeof readContext>>, fields: Record<string, unknown>) => {
    const response = await page.request.put('/api/user/context', {
      headers,
      data: { schemaVersion: 2, expectedVersion: snapshot.version, action: 'save_draft', context: { ...snapshot.context, ...fields } },
    })
    expect(response.status()).toBe(200)
  }
  const readBridge = async () => {
    const response = await page.request.get('/api/career-context', { headers })
    expect(response.status()).toBe(200)
    return response.json()
  }
  const before = await readContext()
  const bridgeBefore = await readBridge()
  const plannedGoal = 'Explorar coordinación de operaciones'
  const secondGoal = 'Explorar coordinación de inventarios'
  const otherTabGoal = 'Explorar logística'
  const draftTitle = `Experiencia sintética ${randomUUID().slice(0, 8)}`
  let evidenceId: string | undefined

  try {
    await page.route('**/api/user/context', route => route.abort(), { times: 1 })
    await page.goto('/app/evidence')
    const goal = page.getByRole('textbox', { name: c.goal })
    const save = page.getByRole('button', { name: c.saveGoal })
    const readError = page.getByRole('alert').filter({ hasText: c.loadFailed })
    await expect(readError).toBeVisible()
    await readError.getByRole('button', { name: c.retry }).click()
    await expect(goal).toBeVisible()
    await expect(goal).toHaveValue(before.context?.careerGoal ?? '')
    await goal.fill(plannedGoal)
    await page.route('**/api/user/context', route => route.abort(), { times: 1 })
    await save.click()
    await expect(page.getByText(c.failed, { exact: true })).toBeVisible()
    await expect(goal).toHaveValue(plannedGoal)
    await save.click()
    await expect(page.getByRole('status').getByText(c.saved, { exact: true })).toBeVisible()

    const firstSave = await readContext()
    expect(firstSave.context.careerGoal).toBe(plannedGoal)
    expect(firstSave.completedAt).toBe(before.completedAt)
    await goal.fill(secondGoal)
    await putContext(firstSave, { careerGoal: otherTabGoal, profession: 'Ocupación sintética de otra pestaña' })
    await save.click()
    await expect(page.getByText(c.conflict, { exact: true })).toBeVisible()
    await expect(goal).toHaveValue(secondGoal)
    await expect(save).toBeDisabled()
    await page.getByRole('button', { name: c.compare }).click()
    await expect(page.getByText(c.current, { exact: true })).toBeVisible()
    await expect(page.getByText(otherTabGoal, { exact: true })).toBeVisible()
    await expect(goal).toHaveValue(secondGoal)
    await save.click()
    await expect(page.getByText(c.saved, { exact: true })).toBeVisible()
    expect((await readContext()).context.profession).toBe('Ocupación sintética de otra pestaña')
    expect(await readBridge()).toEqual(bridgeBefore)

    await page.getByRole('link', { name: c.add, exact: true }).focus()
    await page.keyboard.press('Enter')
    await page.locator('#title').fill(draftTitle)
    await page.locator('#situation').fill('Organizamos el inventario de un punto de entrega.')
    const created = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/evidence')
    await page.getByRole('button', { name: c.saveDraft }).click()
    const createdResponse = await created
    expect(createdResponse.status()).toBe(201)
    evidenceId = String((await createdResponse.json()).id)
    await expect(page.getByRole('heading', { name: c.draftSaved })).toBeVisible()

    await page.getByRole('button', { name: c.menu, exact: true }).click()
    await page.getByRole('button', { name: c.signOut, exact: true }).click()
    await page.waitForURL(url => url.pathname === '/')
    await login(page, credentials!.email, credentials!.password)
    headers = await authorization(page)
    await page.goto('/app/evidence')
    await expect(goal).toHaveValue(secondGoal)
    await page.getByRole('link', { name: `${c.edit}: ${draftTitle}` }).click()
    await expect(page.locator('#title')).toHaveValue(draftTitle)
    await expect(page.locator('#situation')).toHaveValue('Organizamos el inventario de un punto de entrega.')

    await page.locator('#responsibility').fill('Registré los objetos recibidos.')
    await page.locator('#actions-0').fill('Comparé los objetos con el listado de entrega.')
    await page.locator('#delivered').fill('Un listado actualizado.')
    await page.getByRole('radio', { name: c.unknown }).check()
    await page.getByRole('button', { name: c.review }).click()
    const confirm = page.getByRole('button', { name: c.confirm, exact: true })
    await expect(confirm).toBeDisabled()
    await page.getByRole('checkbox', { name: c.reviewed }).check()
    await confirm.click()
    await expect(page.getByRole('heading', { name: c.confirmed })).toBeVisible()

    await page.goto('/app/evidence')
    const remove = page.getByRole('button', { name: `${c.remove}: ${draftTitle}` })
    await remove.click()
    const dialog = page.getByRole('dialog', { name: c.dialog })
    await dialog.getByRole('button', { name: c.cancel }).click()
    await expect(remove).toBeFocused()
    await remove.click()
    await dialog.getByRole('button', { name: c.removeYes }).click()
    await expect(page.getByText(c.removed, { exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: draftTitle })).toHaveCount(0)
    expect((await page.request.get(`/api/evidence/${evidenceId}`, { headers })).status()).toBe(404)
    evidenceId = undefined
  } finally {
    if (evidenceId) await page.request.delete(`/api/evidence/${evidenceId}`, { headers })
    const latest = await readContext()
    if (latest.version !== before.version) {
      await putContext(latest, { careerGoal: before.context?.careerGoal ?? null, profession: before.context?.profession ?? null })
    }
  }
})
