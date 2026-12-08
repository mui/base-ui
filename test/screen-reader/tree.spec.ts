import { expect } from '@playwright/test';
import { screenReaderTest as test } from '@guidepup/playwright';
import { openFixture, tabToItem, waitForPhrase } from './utils';

test.skip(process.platform !== 'win32', 'The keys and announcements are checked with NVDA.');
test.use({ screenReaderStartOptions: { capture: true } });

// NVDA presents tree items, and the rows of a treegrid, as tree view items and switches to focus
// mode for them, so arrow keys reach the tree rather than moving the browse mode cursor.

test('announces the tree name and a row by its level and position', async ({
  page,
  screenReader,
}) => {
  await openFixture(page, screenReader, 'tree/Basic');

  const rootPhrase = await tabToItem(screenReader, /documents/i);
  await waitForPhrase(screenReader, /file system/i);
  expect(rootPhrase).toMatch(/level 1/i);
  expect(rootPhrase).toMatch(/1 of 3/i);

  await screenReader.clearSpokenPhraseLog();
  await screenReader.press('ArrowDown');
  const childPhrase = await waitForPhrase(screenReader, /resume/i);
  expect(childPhrase).toMatch(/level 2/i);
  expect(childPhrase).toMatch(/1 of 2/i);
});

test('announces when a row expands and collapses', async ({ page, screenReader }) => {
  await openFixture(page, screenReader, 'tree/Basic');
  const row = page.getByRole('treeitem', { name: 'Documents' });

  expect(await tabToItem(screenReader, /documents/i)).toMatch(/expanded/i);

  await screenReader.clearSpokenPhraseLog();
  await screenReader.press('ArrowLeft');
  await expect(row).toHaveAttribute('aria-expanded', 'false');
  await waitForPhrase(screenReader, /collapsed/i);

  await screenReader.clearSpokenPhraseLog();
  await screenReader.press('ArrowRight');
  await expect(row).toHaveAttribute('aria-expanded', 'true');
  await waitForPhrase(screenReader, /expanded/i);
});

test('announces the selection of a row', async ({ page, screenReader }) => {
  await openFixture(page, screenReader, 'tree/Basic');
  await tabToItem(screenReader, /documents/i);

  await screenReader.clearSpokenPhraseLog();
  await screenReader.press('Space');
  await expect(page.getByRole('treeitem', { name: 'Documents' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await waitForPhrase(screenReader, /(?<!not )selected/i);
});

test('announces the checked state of an item with a checkbox, not the checkbox', async ({
  page,
  screenReader,
}) => {
  await openFixture(page, screenReader, 'tree/CheckboxSelection');
  await tabToItem(screenReader, /documents/i);
  await screenReader.press('ArrowDown');

  await screenReader.clearSpokenPhraseLog();
  await screenReader.press('Space');
  const resume = page.getByRole('treeitem', { name: 'Resume' });
  await expect(resume).toHaveAttribute('aria-checked', 'true');
  expect(await waitForPhrase(screenReader, /(?<!not )checked/i)).not.toMatch(/check ?box/i);

  await screenReader.clearSpokenPhraseLog();
  await screenReader.press('Space');
  await expect(resume).toHaveAttribute('aria-checked', 'false');
  expect(await waitForPhrase(screenReader, /not checked/i)).not.toMatch(/check ?box/i);
});

test('announces a parent with some checked children as half checked', async ({
  page,
  screenReader,
}) => {
  await openFixture(page, screenReader, 'tree/CheckboxSelection');
  await tabToItem(screenReader, /documents/i);
  await screenReader.press('ArrowDown');
  await screenReader.press('Space');
  const documents = page.getByRole('treeitem', { name: 'Documents' });
  await expect(documents).toHaveAttribute('aria-checked', 'mixed');

  await screenReader.clearSpokenPhraseLog();
  await screenReader.press('ArrowUp');

  expect(await waitForPhrase(screenReader, /documents/i)).toMatch(/half checked/i);
});

test('does not announce an unchecked item as not selected', async ({ page, screenReader }) => {
  await openFixture(page, screenReader, 'tree/CheckboxSelection');

  // An unchecked item has no aria-selected, and the tree isn't multiselectable, which would
  // have Firefox expose every item as selectable.
  await expect(page.getByRole('tree')).not.toHaveAttribute('aria-multiselectable');
  expect(await tabToItem(screenReader, /documents/i)).not.toMatch(/not selected/i);
});

test('names the tree from Tree.Label', async ({ page, screenReader }) => {
  await openFixture(page, screenReader, 'tree/CheckboxSelection');

  await tabToItem(screenReader, /documents/i);

  // The log starts after the reader settled into the page, so the label's text here is the name
  // of the tree that focus entered, not page content read in browse mode.
  await waitForPhrase(screenReader, /files to share/i);
});

test('announces the selection count without repeating the state of the item', async ({
  page,
  screenReader,
}) => {
  await openFixture(page, screenReader, 'tree/CheckboxStatus');
  await tabToItem(screenReader, /documents/i);
  await screenReader.clearSpokenPhraseLog();
  await screenReader.press('ArrowDown');
  await waitForPhrase(screenReader, /resume/i);

  // The reader announces the new state of the row, so the status adds nothing.
  await screenReader.clearSpokenPhraseLog();
  await screenReader.press('Space');
  await expect(page.getByRole('treeitem', { name: 'Resume' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  expect(await waitForPhrase(screenReader, /(?<!not )checked/i)).not.toMatch(/resume/i);

  await screenReader.clearSpokenPhraseLog();
  await screenReader.press('ArrowDown');
  await waitForPhrase(screenReader, /cover letter/i);

  // Selecting both children selects their parent too, which only the count tells.
  await screenReader.clearSpokenPhraseLog();
  await screenReader.press('Space');
  await waitForPhrase(screenReader, /3 items selected/i);

  // Unchecking deselects the parent too. The status counts what is left without naming
  // Resume, which would sound as if it had just been selected.
  await screenReader.clearSpokenPhraseLog();
  await screenReader.press('Space');
  expect(await waitForPhrase(screenReader, /1 item selected/i)).not.toMatch(/resume/i);
});
