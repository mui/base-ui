import { expect } from '@playwright/test';
import { screenReaderTest as test } from '@guidepup/playwright';
import type { ScreenReaderPlaywright } from '@guidepup/playwright';
import { navigateToItem } from './utils';

test.skip(process.platform !== 'win32', 'This regression covers NVDA on Windows.');
test.use({ screenReaderStartOptions: { capture: true } });

// Guidepup only records speech while one of its own commands runs, so each toast is triggered
// through the screen reader instead of a Playwright click.
async function activate(screenReader: ScreenReaderPlaywright, name: RegExp) {
  await navigateToItem(screenReader, name);
  await screenReader.clearSpokenPhraseLog();
  await screenReader.act();
  return (await screenReader.spokenPhraseLog()).join(' ');
}

test('announces toast title and description once at each priority', async ({
  page,
  screenReader,
}) => {
  await page.goto('/e2e-fixtures/ToastAnnouncements#no-dev');
  await page.locator('[data-testid="testcase"]:not([aria-busy="true"])').waitFor();
  await screenReader.navigateToWebContent();

  const politeSpeech = await activate(screenReader, /add polite toast/i);
  await expect(page.locator('[aria-live="polite"]')).toContainText('Changes saved');
  expect(politeSpeech).toMatch(/Changes saved[\s.,]+Your document is up to date/);
  expect(politeSpeech.match(/Changes saved/g)).toHaveLength(1);
  expect(politeSpeech.match(/Your document is up to date/g)).toHaveLength(1);

  const urgentSpeech = await activate(screenReader, /add urgent toast/i);
  await expect(page.locator('[aria-live="assertive"]')).toContainText('Upload failed');
  expect(urgentSpeech).toMatch(/Upload failed[\s.,]+Please try again/);
  expect(urgentSpeech.match(/Upload failed/g)).toHaveLength(1);
  expect(urgentSpeech.match(/Please try again/g)).toHaveLength(1);
});

test('announces promise completion', async ({ page, screenReader }) => {
  await page.goto('/e2e-fixtures/ToastAnnouncements#no-dev');
  await page.locator('[data-testid="testcase"]:not([aria-busy="true"])').waitFor();
  await screenReader.navigateToWebContent();

  expect(await activate(screenReader, /start upload/i)).toContain('Uploading document');
  expect(await activate(screenReader, /finish upload/i)).toContain('Document uploaded');
});
