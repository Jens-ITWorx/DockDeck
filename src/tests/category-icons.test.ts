import { describe, expect, it } from "vitest";
import {
  categoryIconOptions,
  nextAvailableCategoryIcon,
  resolveCategoryIcon,
} from "../client/categoryIcons.js";

const canonicalCategoryIcons = [
  "Play",
  "Download",
  "FileText",
  "Image",
  "Home",
  "ShieldCheck",
  "Network",
  "Activity",
  "Code2",
  "Bot",
  "Database",
  "Server",
  "Gamepad2",
  "Wrench",
  "Archive",
  "Star",
] as const;

describe("category icons", () => {
  it("renders every canonical category with a distinct supported icon", () => {
    const optionIds = categoryIconOptions.map((option) => option.id);
    expect(new Set(optionIds).size).toBe(optionIds.length);
    expect(optionIds).toEqual(
      expect.arrayContaining([...canonicalCategoryIcons]),
    );

    const components = canonicalCategoryIcons.map(resolveCategoryIcon);
    expect(new Set(components).size).toBe(canonicalCategoryIcons.length);
  });

  it("keeps a safe generic fallback for imported custom values", () => {
    expect(resolveCategoryIcon("LegacyCustomIcon")).toBe(
      resolveCategoryIcon("Layers3"),
    );
  });

  it("assigns a still-unused icon to a newly created category", () => {
    expect(nextAvailableCategoryIcon(["Layers3", "Play"])).toBe("Download");
  });
});
