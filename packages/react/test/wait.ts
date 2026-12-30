import { vi } from 'vitest';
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

// Holds the animation frames requested from now on until the test runs them.
export function holdFrames() {
  const frames = new Map<number, FrameRequestCallback>();
  let lastId = 0;
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    lastId += 1;
    frames.set(lastId, callback);
    return lastId;
  });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
    frames.delete(id);
  });
  return () =>
    act(async () => {
      vi.mocked(window.requestAnimationFrame).mockRestore();
      vi.mocked(window.cancelAnimationFrame).mockRestore();
      frames.forEach((callback) => callback(performance.now()));
    });
}
