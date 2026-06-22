import { describe, expect, it } from "vitest";
import { ZenMoneyOperationQueue } from "../src/zenmoney/operation-queue.js";

describe("ZenMoneyOperationQueue", () => {
  it("runs operations serially in call order", async () => {
    const queue = new ZenMoneyOperationQueue();
    const events: string[] = [];

    const first = queue.run(async () => {
      events.push("first:start");
      await Promise.resolve();
      events.push("first:end");
      return 1;
    });

    const second = queue.run(async () => {
      events.push("second:start");
      events.push("second:end");
      return 2;
    });

    await expect(Promise.all([first, second])).resolves.toEqual([1, 2]);
    expect(events).toEqual(["first:start", "first:end", "second:start", "second:end"]);
  });

  it("continues after a failed operation", async () => {
    const queue = new ZenMoneyOperationQueue();
    const events: string[] = [];

    await expect(
      queue.run(async () => {
        events.push("failed:start");
        throw new Error("boom");
      })
    ).rejects.toThrow("boom");

    await expect(
      queue.run(async () => {
        events.push("next:start");
        return "ok";
      })
    ).resolves.toBe("ok");

    expect(events).toEqual(["failed:start", "next:start"]);
  });
});
