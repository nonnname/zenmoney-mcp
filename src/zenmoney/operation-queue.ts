export class ZenMoneyOperationQueue {
  private tail: Promise<unknown> = Promise.resolve();

  run<T>(operation: () => Promise<T> | T): Promise<T> {
    const runAfterTail = this.tail.then(operation, operation);
    this.tail = runAfterTail.catch(() => undefined);
    return runAfterTail;
  }
}
