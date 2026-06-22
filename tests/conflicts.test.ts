import { describe, expect, it } from "vitest";
import {
  appliedWriteResult,
  conflictWriteResult,
  writeVerificationFailed
} from "../src/zenmoney/conflicts.js";

describe("write conflict results", () => {
  it("creates stable applied results", () => {
    expect(
      appliedWriteResult({
        entity: "transaction",
        id: "tx-1",
        operation: "update",
        serverTimestampBefore: 10,
        serverTimestampAfter: 11,
        sentChanged: 100,
        snapshotChanged: 100
      })
    ).toEqual({
      status: "applied",
      entity: "transaction",
      id: "tx-1",
      operation: "update",
      serverTimestampBefore: 10,
      serverTimestampAfter: 11,
      sentChanged: 100,
      snapshotChanged: 100
    });
  });

  it("creates stable conflict results", () => {
    expect(
      conflictWriteResult({
        code: "pre_sync_conflict",
        entity: "transaction",
        id: "tx-1",
        expectedChanged: 100,
        actualChanged: 101,
        message: "Entity changed remotely; reload it before retrying."
      })
    ).toEqual({
      status: "conflict",
      code: "pre_sync_conflict",
      entity: "transaction",
      id: "tx-1",
      expectedChanged: 100,
      actualChanged: 101,
      message: "Entity changed remotely; reload it before retrying."
    });
  });

  it("creates verification failure results", () => {
    expect(writeVerificationFailed("merchant", "merchant-1")).toEqual({
      status: "conflict",
      code: "verification_failed",
      entity: "merchant",
      id: "merchant-1",
      message:
        "Write response did not confirm the requested merchant change; run a full sync before retrying."
    });
  });
});
