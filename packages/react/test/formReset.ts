import { act, screen } from '@mui/internal-test-utils';

/**
 * Resets a form from script. The browser restores default values before React commits.
 */
export async function resetForm(form = screen.getByTestId<HTMLFormElement>('form')) {
  await act(async () => {
    form.reset();
  });
}

/**
 * Activates a reset button with a trusted event, which lets React commit between the `reset` event
 * and the browser restoring default values. Browser-only.
 */
export async function clickResetButton(button = screen.getByRole('button', { name: 'Reset' })) {
  const reactGlobals = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const actEnvironment = reactGlobals.IS_REACT_ACT_ENVIRONMENT;
  // `act()` would defer React's commit past the restore, hiding the ordering under test.
  reactGlobals.IS_REACT_ACT_ENVIRONMENT = false;
  try {
    const { userEvent } = await import('vitest/browser');
    // Firefox can drop a real mouse click late in a long test file.
    button.focus();
    await userEvent.keyboard('{Enter}');
    // Let pending popup transitions update before `act()` warnings are back on.
    for (let frame = 0; frame < 2; frame += 1) {
      // eslint-disable-next-line no-await-in-loop
      await new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
    }
  } finally {
    reactGlobals.IS_REACT_ACT_ENVIRONMENT = actEnvironment;
  }
}
