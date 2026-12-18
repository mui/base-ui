import * as React from 'react';
import { act, createRenderer, fireEvent, screen, waitFor, within } from '@mui/internal-test-utils';
import { describe, expect, it } from 'vitest';
import '@testing-library/jest-dom/vitest';
import '../../../../../../css/index.css';
import UpdatingItemsCSS from './updating-items/css-modules';
import UpdatingItemsTailwind from './updating-items/tailwind';
import HighFrequencyCSS from './high-frequency-updates/css-modules';
import HighFrequencyTailwind from './high-frequency-updates/tailwind';
import StickyCSS from './sticky-ancestors/css-modules';
import StickyTailwind from './sticky-ancestors/tailwind';
import FilteringCSS from './filtering/css-modules';
import FilteringTailwind from './filtering/tailwind';
import IndentGuidesCSS from './indent-guides/css-modules';
import IndentGuidesTailwind from './indent-guides/tailwind';
import LinksCSS from './links/css-modules';
import LinksTailwind from './links/tailwind';
import ControlsCSS from './controls/css-modules';
import ControlsTailwind from './controls/tailwind';
import VirtualizedCSS from './virtualized/css-modules';
import VirtualizedTailwind from './virtualized/tailwind';
import MultipleSelectionCSS from './multiple-selection/css-modules';
import MultipleSelectionTailwind from './multiple-selection/tailwind';
import OptInSelectionCSS from './opt-in-selection/css-modules';
import OptInSelectionTailwind from './opt-in-selection/tailwind';
import SelectionPropagationCSS from './selection-propagation/css-modules';
import SelectionPropagationTailwind from './selection-propagation/tailwind';

const isJSDOM = window.navigator.userAgent.includes('jsdom');

const getRow = (id: string) => document.querySelector<HTMLElement>(`[data-item-value="${id}"]`);

/** Focuses the row of `itemValue`, then scrolls the list away from it with the wheel. */
async function scrollAwayFrom(itemValue: string, scrollTop: number) {
  await waitFor(() => expect(getRow(itemValue)).not.toBe(null));
  const row = getRow(itemValue)!;
  await act(async () => row.focus());
  const list = screen.getByRole('tree');
  await act(async () => {
    list.scrollTop = scrollTop;
    list.dispatchEvent(new Event('scroll'));
  });
  await waitFor(() => expect(getRow('folder-001')).toBe(null));
  return { row, list };
}

/** Selects a range from Resume.pdf to Notes.txt. */
function selectRange() {
  fireEvent.click(getRow('resume')!);
  fireEvent.click(getRow('notes')!, { shiftKey: true });
}

/** Checks Documents, which also checks the items inside it. */
function checkDocuments() {
  fireEvent.click(getRow('documents')!);
}

const CONTROLS_DEMOS = [
  { name: 'css-modules', Demo: ControlsCSS },
  { name: 'tailwind', Demo: ControlsTailwind },
];

const VIRTUALIZED_DEMOS = [
  { name: 'css-modules', Demo: VirtualizedCSS },
  { name: 'tailwind', Demo: VirtualizedTailwind },
];

describe.skipIf(isJSDOM)('Tree demo interactions', () => {
  const { render } = createRenderer();
  // The docs page wraps each demo in `[data-demo]`, which undoes the Tailwind reset in
  // CSS Modules demos, so layout assertions run against the page's styles.
  const renderDemo = (demo: { name: string; Demo: React.ComponentType }) =>
    render(
      <div data-demo={demo.name}>
        <demo.Demo />
      </div>,
    );

  it.each([
    { name: 'css-modules', Demo: FilteringCSS },
    { name: 'tailwind', Demo: FilteringTailwind },
  ])('describes the items matching the filter in the $name filtering demo', async (demoCase) => {
    await renderDemo(demoCase);

    expect(screen.getByRole('treeitem', { name: 'Invoice_Q1.pdf' })).toHaveAttribute(
      'aria-description',
      'Match',
    );
    // An ancestor kept for context isn't a match.
    expect(screen.getByRole('treeitem', { name: 'Documents' })).not.toHaveAttribute(
      'aria-description',
    );
  });

  it.each(CONTROLS_DEMOS)(
    "moves through a task's controls with the arrow keys, then toggles and removes it in the $name controls demo",
    async (demoCase) => {
      await renderDemo(demoCase);
      const row = screen.getByRole('row', { name: 'Wireframes' });
      const link = screen.getByRole('link', { name: 'Wireframes' });
      const input = screen.getByRole('textbox', {
        name: 'Estimate for Wireframes, in hours',
      }) as HTMLInputElement;
      const done = screen.getByRole('switch', { name: 'Mark Wireframes as done' });
      const remove = screen.getByRole('button', { name: 'Remove Wireframes' });

      act(() => row.focus());
      fireEvent.keyDown(row, { key: 'ArrowRight' });
      expect(link).toHaveFocus();
      fireEvent.keyDown(link, { key: 'ArrowRight' });
      expect(input).toHaveFocus();
      input.setSelectionRange(input.value.length, input.value.length);
      fireEvent.keyDown(input, { key: 'ArrowRight' });
      expect(done).toHaveFocus();
      fireEvent.keyDown(done, { key: 'ArrowRight' });
      expect(remove).toHaveFocus();

      // The arrows go back through every control.
      fireEvent.keyDown(remove, { key: 'ArrowLeft' });
      expect(done).toHaveFocus();
      fireEvent.keyDown(done, { key: 'ArrowLeft' });
      expect(input).toHaveFocus();

      act(() => done.focus());
      expect(done).toHaveAttribute('aria-checked', 'true');
      fireEvent.click(done);
      expect(done).toHaveAttribute('aria-checked', 'false');
      // Down stays in the column.
      fireEvent.keyDown(done, { key: 'ArrowDown' });
      expect(screen.getByRole('switch', { name: 'Mark Homepage copy as done' })).toHaveFocus();

      fireEvent.click(remove);
      expect(screen.queryByRole('row', { name: 'Wireframes' })).toBe(null);
    },
  );

  it.each(CONTROLS_DEMOS)(
    'keeps edits after reopening a project in the $name controls demo',
    async (demoCase) => {
      const { user } = await renderDemo(demoCase);
      const project = within(screen.getByRole('row', { name: 'Website redesign' }));
      const estimate = () =>
        screen.getByRole('textbox', { name: 'Estimate for Wireframes, in hours' });
      const done = () => screen.getByRole('switch', { name: 'Mark Wireframes as done' });
      await user.clear(estimate());
      await user.type(estimate(), '17');
      await user.click(done());
      expect(estimate()).toHaveValue('17');
      expect(done()).toHaveAttribute('aria-checked', 'false');
      await user.click(project.getByRole('button', { name: 'Collapse' }));
      expect(screen.queryByRole('row', { name: 'Wireframes' })).toBeNull();
      await user.click(project.getByRole('button', { name: 'Expand' }));
      expect(estimate()).toHaveValue('17');
      expect(done()).toHaveAttribute('aria-checked', 'false');
    },
  );

  it.each(CONTROLS_DEMOS)(
    'keeps the column while Arrow Down crosses a project in the $name controls demo',
    async (demoCase) => {
      const { user } = await renderDemo(demoCase);
      const done = screen.getByRole('switch', { name: 'Mark Homepage copy as done' });
      act(() => done.focus());
      expect(done).toHaveFocus();

      await user.keyboard('{ArrowDown}');
      // The project has no controls, so its summary spans the row and takes focus.
      const project = screen.getByRole('row', { name: 'Mobile app' });
      const summary = within(project).getByRole('rowheader');
      expect(summary).toHaveFocus();
      expect(summary).toHaveAttribute('aria-colspan', '4');
      const remove = screen.getByRole('button', { name: 'Remove Homepage copy' });
      expect(summary.getBoundingClientRect().right).toBeGreaterThanOrEqual(
        remove.getBoundingClientRect().right,
      );

      await user.keyboard('{ArrowDown}');
      expect(screen.getByRole('switch', { name: 'Mark Login screen as done' })).toHaveFocus();
    },
  );

  it.each([
    { name: 'css-modules', Demo: UpdatingItemsCSS },
    { name: 'tailwind', Demo: UpdatingItemsTailwind },
  ])(
    'keeps focus on Delete and announces the deletion in the $name updating demo',
    async (demoCase) => {
      const { user } = await renderDemo(demoCase);
      await user.click(screen.getByRole('treeitem', { name: 'Resume.pdf' }));
      const deleteButton = screen.getByRole('button', { name: 'Delete' });
      act(() => deleteButton.focus());
      expect(deleteButton).toHaveFocus();

      await user.keyboard('{Enter}');

      expect(screen.queryByRole('treeitem', { name: 'Resume.pdf' })).toBe(null);
      expect(deleteButton).toHaveAttribute('aria-disabled', 'true');
      expect(deleteButton).toHaveFocus();
      expect(screen.getByRole('status')).toHaveTextContent('Deleted Resume.pdf');
    },
  );

  it.each([
    { name: 'css-modules', Demo: UpdatingItemsCSS },
    { name: 'tailwind', Demo: UpdatingItemsTailwind },
  ])(
    'applies each toolbar action as a transaction in the $name updating demo',
    async (demoCase) => {
      await renderDemo(demoCase);
      const rowNames = () => screen.getAllByRole('treeitem').map((row) => row.textContent);

      fireEvent.click(screen.getByRole('treeitem', { name: 'Notes.txt' }));
      fireEvent.click(screen.getByRole('button', { name: 'New file' }));
      const names = rowNames();
      expect(names[names.indexOf('Notes.txt') + 1]).toMatch(/^Untitled \d+\.txt$/);

      fireEvent.click(screen.getByRole('treeitem', { name: 'Documents' }));
      fireEvent.click(screen.getByRole('button', { name: 'Sort' }));
      expect(rowNames().slice(1, 4)).toEqual(['Budget.xlsx', 'Notes.txt', 'Resume.pdf']);

      fireEvent.click(screen.getByRole('treeitem', { name: 'Photos' }));
      fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
      await waitFor(() =>
        expect(screen.getByRole('treeitem', { name: 'Photos' })).toHaveAttribute('aria-level', '2'),
      );
      expect(screen.getByRole('treeitem', { name: 'Archive' })).toHaveAttribute('aria-level', '1');

      fireEvent.click(screen.getByRole('button', { name: 'Unarchive' }));
      expect(screen.queryByRole('treeitem', { name: 'Archive' })).toBe(null);
      const rootNames = screen
        .getAllByRole('treeitem')
        .filter((row) => row.getAttribute('aria-level') === '1')
        .map((row) => row.textContent);
      expect(rootNames).toEqual(['Documents', 'Photos', 'Todo.md']);
      expect(screen.getByRole('button', { name: 'Archive' })).toBeVisible();

      // An item whose folder was archived after it goes back to the root.
      fireEvent.click(screen.getByRole('treeitem', { name: 'Notes.txt' }));
      fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
      fireEvent.click(screen.getByRole('treeitem', { name: 'Documents' }));
      fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
      fireEvent.click(screen.getByRole('treeitem', { name: 'Notes.txt' }));
      fireEvent.click(screen.getByRole('button', { name: 'Unarchive' }));
      expect(screen.getByRole('treeitem', { name: 'Notes.txt' })).toHaveAttribute(
        'aria-level',
        '1',
      );
      expect(screen.getByRole('button', { name: 'Archive' })).toBeVisible();

      // A folder whose files were all deleted still takes new files.
      fireEvent.click(screen.getByRole('treeitem', { name: 'Photos' }).querySelector('button')!);
      for (const name of ['Sunset.jpg', 'Beach.png']) {
        fireEvent.click(screen.getByRole('treeitem', { name }));
        fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
      }
      fireEvent.click(screen.getByRole('treeitem', { name: 'Photos' }));
      fireEvent.click(screen.getByRole('button', { name: 'New file' }));
      const photosNames = rowNames();
      const newFile = photosNames[photosNames.indexOf('Photos') + 1]!;
      expect(newFile).toMatch(/^Untitled \d+\.txt$/);
      expect(screen.getByRole('treeitem', { name: newFile })).toHaveAttribute('aria-level', '2');

      fireEvent.click(screen.getByRole('treeitem', { name: 'Todo.md' }));
      fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
      expect(screen.queryByRole('treeitem', { name: 'Todo.md' })).toBe(null);
    },
  );

  it.each([
    { name: 'css-modules', Demo: UpdatingItemsCSS },
    { name: 'tailwind', Demo: UpdatingItemsTailwind },
  ])('sorts the top level from a top-level file in the $name updating demo', async (demoCase) => {
    await renderDemo(demoCase);
    const rootNames = () =>
      screen
        .getAllByRole('treeitem')
        .filter((row) => row.getAttribute('aria-level') === '1')
        .map((row) => row.textContent);
    fireEvent.click(screen.getByRole('treeitem', { name: 'Photos' }));
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    await waitFor(() => expect(rootNames()).toEqual(['Documents', 'Todo.md', 'Archive']));

    fireEvent.click(screen.getByRole('treeitem', { name: 'Todo.md' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sort' }));

    expect(rootNames()).toEqual(['Archive', 'Documents', 'Todo.md']);
  });

  it.each([
    { name: 'css-modules', Demo: IndentGuidesCSS },
    { name: 'tailwind', Demo: IndentGuidesTailwind },
  ])(
    "draws each indent guide under its ancestor's expansion trigger in the $name indent guides demo",
    async (demoCase) => {
      await renderDemo(demoCase);
      const row = screen.getByRole('treeitem', { name: 'Invoice_Q1.pdf' });
      const lines = Array.from(row.querySelectorAll('[data-level]'));
      expect(lines).toHaveLength(2);

      const centerOf = (element: Element) => {
        const rect = element.getBoundingClientRect();
        return rect.left + rect.width / 2;
      };
      for (const [index, ancestor] of ['Documents', 'Invoices'].entries()) {
        const trigger = screen.getByRole('button', { name: `Collapse ${ancestor}` });
        expect(Math.abs(centerOf(lines[index]) - centerOf(trigger))).toBeLessThan(1);
        expect(lines[index].getBoundingClientRect().height).toBe(
          row.getBoundingClientRect().height,
        );
      }
    },
  );

  it.each([
    { name: 'css-modules', Demo: LinksCSS },
    { name: 'tailwind', Demo: LinksTailwind },
  ])(
    'follows a link with Space, and adds a page with its control in the $name links demo',
    async (demoCase) => {
      const { user } = await renderDemo(demoCase);
      expect(screen.getByRole('link', { name: 'Quick start' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      const row = screen.getByRole('row', { name: 'Accessibility' });
      act(() => row.focus());
      await user.keyboard('{ArrowRight}');
      const link = screen.getByRole('link', { name: 'Accessibility' });
      expect(link).toHaveFocus();

      await user.keyboard(' ');

      expect(link).toHaveAttribute('aria-current', 'page');
      expect(
        screen.getAllByRole('row').filter((item) => item.hasAttribute('aria-selected')),
      ).toEqual([]);

      // The Add button of the row, then Down to the same button of the next row.
      await user.keyboard('{ArrowRight}');
      expect(screen.getByRole('button', { name: 'Add a page in Accessibility' })).toHaveFocus();
      await user.keyboard('{ArrowDown}');
      expect(screen.getByRole('button', { name: 'Add a page in Meeting notes' })).toHaveFocus();

      await user.keyboard('{Enter}');
      expect(screen.getByRole('row', { name: 'Meeting notes' })).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      expect(screen.getByRole('row', { name: /^Untitled \d+$/ })).toBeVisible();
    },
  );

  it.each([
    { name: 'css-modules', Demo: HighFrequencyCSS },
    { name: 'tailwind', Demo: HighFrequencyTailwind },
  ])('streams updates until they stop in the $name high-frequency demo', async (demoCase) => {
    await renderDemo(demoCase);
    const traffic = () => screen.getAllByText(/req\/s$/).map((element) => element.textContent);
    const initial = traffic();

    fireEvent.click(screen.getByRole('button', { name: 'Start live updates' }));
    await waitFor(() => expect(traffic()).not.toEqual(initial), { timeout: 3000 });

    fireEvent.click(screen.getByRole('button', { name: 'Stop live updates' }));
    const stopped = traffic();
    await new Promise((resolve) => {
      setTimeout(resolve, 400);
    });
    expect(traffic()).toEqual(stopped);
  });

  it.each([
    { name: 'css-modules', Demo: StickyCSS },
    { name: 'tailwind', Demo: StickyTailwind },
  ])(
    'keeps the row of a pinned ancestor clear of the pinned rows in the $name sticky demo',
    async (demoCase) => {
      await renderDemo(demoCase);
      const list = screen.getByRole('tree');
      // The pinned copies are aria-hidden, so they have no role to query.
      const overlay = () => list.parentElement!.querySelector('[aria-hidden]');
      const pinnedLabels = () => Array.from(overlay()?.children ?? [], (row) => row.textContent);
      const expectClearOfPinnedRows = (row: HTMLElement) => {
        const overlayBottom =
          overlay()?.getBoundingClientRect().bottom ?? list.getBoundingClientRect().top;
        expect(row.getBoundingClientRect().top).toBeGreaterThanOrEqual(overlayBottom - 1);
      };

      // Scrolls past the first rows of Level 3, so Level 1 to Level 3 are pinned.
      await act(async () => {
        list.scrollTop = 15 * 28 + 10;
      });
      await waitFor(() => expect(pinnedLabels()).toEqual(['Level 1', 'Level 2', 'Level 3']));

      fireEvent.click(screen.getByText('Level 2', { selector: '[aria-hidden] span' }));
      const level2 = await screen.findByRole('treeitem', { name: 'Level 2' });
      await waitFor(() => expect(level2).toHaveFocus());
      await waitFor(() => expect(pinnedLabels()).toEqual(['Level 1']));
      expectClearOfPinnedRows(level2);

      // Focuses the fourth leaf of Level 3, then goes back up to Level 3 while it is pinned.
      await act(async () => {
        list.scrollTop = 15 * 28 + 10;
      });
      await waitFor(() => expect(pinnedLabels()).toEqual(['Level 1', 'Level 2', 'Level 3']));
      const rows = screen.getAllByRole('treeitem');
      const level3Index = rows.findIndex((row) => row.textContent === 'Level 3');
      // A press focuses the row on mousedown, which a fired click doesn't do.
      act(() => rows[level3Index + 4].focus({ preventScroll: true }));
      fireEvent.click(rows[level3Index + 4]);
      await waitFor(() => expect(rows[level3Index + 4]).toHaveFocus());
      for (let i = 4; i > 0; i -= 1) {
        fireEvent.keyDown(rows[level3Index + i], { key: 'ArrowUp' });
      }
      const level3 = await screen.findByRole('treeitem', { name: 'Level 3' });
      await waitFor(() => expect(level3).toHaveFocus());
      await waitFor(() => expect(pinnedLabels()).toEqual(['Level 1', 'Level 2']));
      expectClearOfPinnedRows(level3);
    },
  );

  it.each([
    { name: 'css-modules', Demo: StickyCSS },
    { name: 'tailwind', Demo: StickyTailwind },
  ])(
    'lines up the label of a leaf with the label of its sibling folder in the $name sticky demo',
    async (demoCase) => {
      await renderDemo(demoCase);
      const labelLeft = (row: HTMLElement, label: string) =>
        within(row).getByText(label).getBoundingClientRect().left;
      // The first "Leaf 1" is a child of Level 1, as Level 2 is.
      const leaf = screen.getAllByRole('treeitem', { name: 'Leaf 1' })[0];
      const folder = screen.getByRole('treeitem', { name: 'Level 2' });
      expect(leaf).toHaveAttribute('aria-level', '2');
      expect(folder).toHaveAttribute('aria-level', '2');

      expect(Math.abs(labelLeft(leaf, 'Leaf 1') - labelLeft(folder, 'Level 2'))).toBeLessThan(1);
    },
  );

  it.each(VIRTUALIZED_DEMOS)(
    'keeps the focused row rendered and focused while the list scrolls away from it in the $name virtualized demo',
    async (demoCase) => {
      await renderDemo(demoCase);
      const { row, list } = await scrollAwayFrom('file-001-02', 5000);
      expect(row).toHaveFocus();

      fireEvent.keyDown(row, { key: ' ' });

      expect(row).toHaveAttribute('aria-selected', 'true');
      expect(row).toHaveFocus();
      expect(list.scrollTop).toBe(5000);
    },
  );

  it.each(VIRTUALIZED_DEMOS)(
    'keeps the focused row rendered once * expands the folders above it in the $name virtualized demo',
    async (demoCase) => {
      await renderDemo(demoCase);
      // Collapse Folder 001 and Folder 002, so Folder 003 comes third.
      const collapse = async (id: string) => {
        const folder = getRow(id)!;
        await act(async () => folder.focus());
        fireEvent.keyDown(folder, { key: 'ArrowLeft' });
        await waitFor(() => expect(folder).toHaveAttribute('aria-expanded', 'false'));
      };
      await collapse('folder-001');
      await collapse('folder-002');
      const { row } = await scrollAwayFrom('folder-003', 20000);

      // Expanding them again moves Folder 003 down by 100 rows.
      fireEvent.keyDown(row, { key: '*' });
      await act(async () => {
        await new Promise((resolve) => {
          requestAnimationFrame(resolve);
        });
      });

      expect(row.isConnected).toBe(true);
      expect(row).toHaveFocus();
    },
  );

  it.each(VIRTUALIZED_DEMOS)(
    'stops keeping the focused row rendered once focus leaves the tree, not when the window loses focus, in the $name virtualized demo',
    async (demoCase) => {
      await render(
        <div data-demo={demoCase.name}>
          <button type="button">Before</button>
          <demoCase.Demo />
        </div>,
      );
      const { row } = await scrollAwayFrom('file-001-02', 5000);

      // As the browser does when the window loses focus: the row keeps focus.
      fireEvent.focusOut(row, { relatedTarget: null });
      await act(async () => {
        await new Promise((resolve) => {
          requestAnimationFrame(resolve);
        });
      });
      expect(row.isConnected).toBe(true);
      expect(row).toHaveFocus();

      const before = screen.getByRole('button', { name: 'Before' });
      await act(async () => before.focus());

      await waitFor(() => expect(row.isConnected).toBe(false));
    },
  );

  it.each([
    {
      name: 'multiple selection',
      variant: 'css-modules',
      Demo: MultipleSelectionCSS,
      select: selectRange,
    },
    {
      name: 'multiple selection',
      variant: 'tailwind',
      Demo: MultipleSelectionTailwind,
      select: selectRange,
    },
    {
      name: 'opt-in selection',
      variant: 'css-modules',
      Demo: OptInSelectionCSS,
      select: selectRange,
    },
    {
      name: 'opt-in selection',
      variant: 'tailwind',
      Demo: OptInSelectionTailwind,
      select: selectRange,
    },
    {
      name: 'selection propagation',
      variant: 'css-modules',
      Demo: SelectionPropagationCSS,
      select: checkDocuments,
    },
    {
      name: 'selection propagation',
      variant: 'tailwind',
      Demo: SelectionPropagationTailwind,
      select: checkDocuments,
    },
  ])('announces how many items are selected in the $variant $name demo', async (demoCase) => {
    await renderDemo({ name: demoCase.variant, Demo: demoCase.Demo });
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();

    demoCase.select();
    expect(status.textContent!.replaceAll('\u2060', '')).toMatch(/^\d+ items selected\.$/);
  });
});
