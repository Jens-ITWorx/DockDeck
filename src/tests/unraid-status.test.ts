import { describe, expect, it } from "vitest";
import {
  parseIni,
  storageFromDisksIni,
} from "../server/integrations/unraid-status.js";

describe("Unraid native status", () => {
  it("parses quoted root values and sectioned disk data", () => {
    expect(parseIni('mdState="STARTED"\nsbSyncErrs="0"').get("root")).toEqual({
      mdState: "STARTED",
      sbSyncErrs: "0",
    });
    const storage = storageFromDisksIni(`
      [disk1]
      name="disk1"
      type="Data"
      status="DISK_OK"
      fsSize="1000"
      fsUsed="600"
      fsFree="400"
      temp="38"
      [cache]
      name="cache"
      type="Cache"
      status="DISK_OK"
      fsSize="500"
      fsUsed="100"
      fsFree="400"
      temp="42"
    `);
    expect(storage).toEqual([
      expect.objectContaining({
        name: "Array",
        kind: "array",
        usedBytes: 600 * 1024,
        hottestTemperatureC: 38,
      }),
      expect.objectContaining({
        name: "cache",
        kind: "pool",
        freeBytes: 400 * 1024,
        hottestTemperatureC: 42,
      }),
    ]);
  });
});
