import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { writeConfig } from "../../../src/config/writer.js";
import { loadConfig } from "../../../src/config/loader.js";
import { withTempDir, createTestConfig } from "../../helpers/tempDir.js";
import type { LocaldomainConfig } from "../../../src/config/schema.js";

describe("writeConfig", () => {
	it("writes valid JSON file", () => {
		withTempDir((dir) => {
			const path = join(dir, "localdomain.config.json");
			const config: LocaldomainConfig = {
				routes: [
					{ pattern: "^app\\.local$", target: "http://127.0.0.1:3000" },
				],
				defaultTarget: "http://127.0.0.1:3004",
			};
			writeConfig(path, config);
			const raw = readFileSync(path, "utf-8");
			const parsed = JSON.parse(raw);
			expect(parsed.routes).toEqual(config.routes);
			expect(parsed.defaultTarget).toBe(config.defaultTarget);
		});
	});

	it("written config can be loaded by loadConfig", () => {
		withTempDir((dir) => {
			const path = join(dir, "localdomain.config.json");
			const config: LocaldomainConfig = {
				routes: [
					{ pattern: "^api\\.local$", target: "http://127.0.0.1:3002" },
				],
				domains: ["api.local"],
			};
			writeConfig(path, config);
			const loaded = loadConfig(path);
			expect(loaded.routes).toEqual(config.routes);
			expect(loaded.domains).toEqual(config.domains);
		});
	});
});
