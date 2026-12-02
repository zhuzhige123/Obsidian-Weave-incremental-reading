import { describe, expect, it } from "vitest";
import { resolveChunkBlockSourcePath } from "../ir-chunk-block-source-path";

describe("resolveChunkBlockSourcePath", () => {
	it("prefers source originalPath over chunk file path", () => {
		expect(
			resolveChunkBlockSourcePath({
				sourceOriginalPath: "Notes/Source.md",
				fallbackSourceFile: "Notes/Displayed.md",
				chunkFilePath: "IR/chunks/abc.md",
			}),
		).toBe("Notes/Source.md");
	});

	it("falls back to schedule item sourceFile then chunk path", () => {
		expect(
			resolveChunkBlockSourcePath({
				sourceOriginalPath: "",
				fallbackSourceFile: "Notes/Displayed.md",
				chunkFilePath: "IR/chunks/abc.md",
			}),
		).toBe("Notes/Displayed.md");

		expect(
			resolveChunkBlockSourcePath({
				chunkFilePath: "IR/chunks/abc.md",
			}),
		).toBe("IR/chunks/abc.md");
	});

	it("returns empty string when no candidate exists", () => {
		expect(resolveChunkBlockSourcePath({})).toBe("");
	});
});
