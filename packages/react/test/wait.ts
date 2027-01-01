import { act } from '@mui/internal-test-utils';

/**
 * Waits for the specified number of milliseconds.
 */
export async function wait(ms: number) {
  await new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Waits for a single animation frame.
 */
export async function waitSingleFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      resolve();
    });
  });
}

// ResizeObserver callbacks run after animation frame callbacks, before paint.
export async function waitForResizeObserver() {
  await act(async () => {
    await waitSingleFrame();
    await waitSingleFrame();
  });
}
