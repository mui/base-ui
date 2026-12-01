/**
 * Holds back the changes requested while a change is written, such as from its change
 * callback, until it's written. They then build on it, where applying them first would
 * have them overwritten by it.
 */
export class NestedChanges {
  private queue: Array<() => void> | null = null;

  /** Runs a change, or queues it while another change is written. */
  public run(change: () => void): void {
    if (this.queue == null) {
      change();
    } else {
      this.queue.push(change);
    }
  }

  /**
   * Writes a change, then runs the changes requested meanwhile. Returns what `write`
   * returns. The callbacks that follow the write belong after this, so that what they
   * request applies at once.
   */
  public write<T>(write: () => T): T {
    if (this.queue != null) {
      return write();
    }
    const queue: Array<() => void> = [];
    this.queue = queue;
    let result: T;
    try {
      result = write();
    } finally {
      this.queue = null;
    }
    for (const change of queue) {
      change();
    }
    return result;
  }
}
