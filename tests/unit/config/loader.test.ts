import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { findConfigPath, loadConfig } from "../../../src/config/loader.js";
import { withTempDir, createTestConfig } from "../../helpers/tempDir.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURE = readFileSync(join(__dirname, "../../fixtures/valid.config.json"), "utf-8");

describe("findConfigPath", () => {
	let origCwd: string;

	beforeEach(() => {
		origCwd = process.cwd();
	});

	afterEach(() => {
		process.chdir(origCwd);
	});

	it("finds config in cwd", () => {
		withTempDir((dir) => {
			createTestConfig(dir, JSON.parse(FIXTURE));
			process.chdir(dir);
			const found = findConfigPath();
			expect(found).not.toBeNull();
			expect(found!.endsWith("localdomain.config.json")).toBe(true);
			expect(found).toContain("localdomain-test-");
		});
	});

	it("returns null when no config exists", () => {
		withTempDir((dir) => {
			process.chdir(dir);
			expect(findConfigPath()).toBe(null);
		});
	});

	it("uses custom path when provided", () => {
		withTempDir((dir) => {
			const configPath = createTestConfig(dir, JSON.parse(FIXTURE));
			process.chdir(dir);
			const found = findConfigPath(configPath);
			expect(found).toBe(configPath);
		});
	});
});

describe("loadConfig", () => {
	it("parses valid JSON config", () => {
		withTempDir((dir) => {
			const path = createTestConfig(dir, JSON.parse(FIXTURE));
			const config = loadConfig(path);
			expect(config.routes).toHaveLength(2);
			expect(config.routes[0]).toEqual({
				pattern: "^app\\.local$",
				target: "http://127.0.0.1:3000",
			});
			expect(config.defaultTarget).toBe("http://127.0.0.1:3004");
			expect(config.certificates?.dir).toBe("./certs");
			expect(config.certificates?.autoGenerate).toBe(true);
		});
	});

	it("throws on invalid JSON", () => {
		withTempDir((dir) => {
			const path = join(dir, "localdomain.config.json");
			writeFileSync(path, "{ invalid }", "utf-8");
			expect(() => loadConfig(path)).toThrow("Invalid JSON");
		});
	});

	it("throws when routes is not array", () => {
		withTempDir((dir) => {
			const path = createTestConfig(dir, { routes: "not-array" });
			expect(() => loadConfig(path)).toThrow("routes");
		});
	});

	it("throws when route lacks pattern or target", () => {
		withTempDir((dir) => {
			const path = createTestConfig(dir, {
				routes: [{ pattern: "^x$" }],
			});
			expect(() => loadConfig(path)).toThrow("pattern");
		});
	});

	it("applies default certificates when absent", () => {
		withTempDir((dir) => {
			const path = createTestConfig(dir, {
				routes: [{ pattern: "^x$", target: "http://x" }],
			});
			const config = loadConfig(path);
			expect(config.certificates).toBeDefined();
			expect(config.certificates?.dir).toBe("./certs");
			expect(config.certificates?.domains).toContain("*.local");
		});
	});
});
