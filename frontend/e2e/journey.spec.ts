import { expect, test, type Page } from '@playwright/test';

async function signUp(page: Page) {
  await page.goto('/register');
  await page.getByLabel('Full name').fill('Asha Rao');
  await page.getByLabel('Email').fill(`asha-${crypto.randomUUID()}@example.com`);
  await page.getByLabel('Password').fill('long-enough');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('No datasets yet.')).toBeVisible();
}

const upload = (page: Page, name: string, text: string) =>
  page.getByLabel('Choose a file').setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });

test('compare all models and read the report', async ({ page }) => {
  test.setTimeout(150_000);
  await signUp(page);
  await page.getByRole('button', { name: 'Two moons' }).click();
  await page.getByLabel('Rows').fill('80');
  await page.getByRole('button', { name: 'Compare models' }).click();

  await expect(page.getByText(/Best classical model: .+ Best quantum model: /)).toBeVisible({ timeout: 90_000 });
  for (const model of ['Logistic regression', 'Random forest', 'SVM Classical', 'SVM, all columns', 'Quantum kernel', 'Variational classifier']) {
    await expect(page.getByRole('row', { name: model }).first()).toContainText(/\d+\.\d ± \d+\.\d/);
  }
  await expect(page.getByRole('heading', { name: 'With noisy hardware' })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('heading', { name: 'With less data' })).toBeVisible({ timeout: 60_000 });

  await page.getByRole('button', { name: 'Variational classifier' }).click();
  const circuit = page.getByRole('img', { name: /Quantum circuit with 2 qubits/ });
  await circuit.getByText('RY').last().hover();
  await expect(page.locator('figcaption')).toContainText('the learned angle t[');

  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Scores (CSV)' }).click();
  expect((await file).suggestedFilename()).toBe('qmlcare-scores.csv');
});

test('upload a table and choose its columns', async ({ page }) => {
  await signUp(page);
  const rows = Array.from({ length: 80 }, (_, i) => `${i},${i % 7},${(i * 13) % 11},${i % 2 ? 'red' : 'blue'},${i % 2 ? 'yes' : 'no'}`);
  await upload(page, 'clinic.csv', ['id,age,dose,color,sick', ...rows].join('\n'));
  await expect(page.getByRole('heading', { name: 'clinic' })).toBeVisible();
  await page.getByLabel('Column to predict').selectOption('sick');
  for (const column of ['id', 'color', 'dose']) await page.getByLabel(`Use ${column}`).uncheck();
  await expect(page.getByText('Too few columns are left.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Compare models' })).toBeDisabled();
  await page.getByLabel('Use dose').check();
  await page.getByLabel('Qubits').selectOption('2');
  await expect(page.getByRole('button', { name: 'Compare models' })).toBeEnabled();
});

test('explain files that cannot be used', async ({ page }) => {
  await signUp(page);
  await upload(page, 'short.csv', 'a,b,c\n1,2,x\n');
  await expect(page.getByRole('alert')).toContainText('at least 60 rows');
});

test('pages are private', async ({ page }) => {
  await page.goto('/datasets');
  await expect(page).toHaveURL(/\/login$/);
});
