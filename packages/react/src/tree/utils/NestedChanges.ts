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

  /** Writes a change, then runs the changes requested meanwhile. */
  public write(write: () => void): void {
    if (this.queue != null) {
      write();
      return;
    }
    const queue: Array<() => void> = [];
    this.queue = queue;
    try {
      write();
    } finally {
      this.queue = null;
    }
    for (const change of queue) {
      change();
    }
  }
}
