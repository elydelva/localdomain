import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { readFileSync, existsSync } from "node:fs";
import { withTempDir, createTestConfig } from "../helpers/tempDir.js";

const CLI = join(process.cwd(), "dist", "cli.js");

function runCli(args: string[], cwd: string): { stdout: string; stderr: string; status: number | null } {
	const r = spawnSync("node", [CLI, ...args], {
		cwd,
		encoding: "utf-8",
		stdio: ["pipe", "pipe", "pipe"],
	});
	return {
		stdout: r.stdout ?? "",
		stderr: r.stderr ?? "",
		status: r.status,
	};
}

describe("CLI e2e", () => {
	it("list shows routes when config exists", () => {
		withTempDir((dir) => {
			createTestConfig(dir, {
				routes: [{ pattern: "^app\\.local$", target: "http://127.0.0.1:3000" }],
				defaultTarget: "http://127.0.0.1:3004",
			});
			const r = runCli(["list"], dir);
			expect(r.status).toBe(0);
			expect(r.stdout).toContain("^app\\.local$");
			expect(r.stdout).toContain("http://127.0.0.1:3000");
		});
	});

	it("list exits 1 without config", () => {
		withTempDir((dir) => {
			const r = runCli(["list"], dir);
			expect(r.status).toBe(1);
			expect(r.stderr).toContain("No config");
		});
	});

	it("add adds route, list shows it", () => {
		withTempDir((dir) => {
			createTestConfig(dir, { routes: [] });
			runCli(["add", "^x\\.local$", "http://127.0.0.1:9999"], dir);
			const r = runCli(["list"], dir);
			expect(r.status).toBe(0);
			expect(r.stdout).toContain("^x\\.local$");
			expect(r.stdout).toContain("http://127.0.0.1:9999");
		});
	});

	it("remove removes route", () => {
		withTempDir((dir) => {
			createTestConfig(dir, {
				routes: [
					{ pattern: "^a\\.local$", target: "http://a" },
					{ pattern: "^b\\.local$", target: "http://b" },
				],
			});
			runCli(["remove", "^a\\.local$"], dir);
			const r = runCli(["list"], dir);
			expect(r.status).toBe(0);
			expect(r.stdout).not.toContain("^a\\.local$");
			expect(r.stdout).toContain("^b\\.local$");
		});
	});

	it("init -y creates config file", () => {
		withTempDir((dir) => {
			const r = runCli(["init", "-y"], dir);
			expect(r.status).toBe(0);
			expect(existsSync(join(dir, "localdomain.config.json"))).toBe(true);
			const list = runCli(["list"], dir);
			expect(list.status).toBe(0);
			expect(list.stdout).toContain("app.local");
		});
	});

	it("init refuses to overwrite existing config", () => {
		withTempDir((dir) => {
			createTestConfig(dir, { routes: [{ pattern: "^x$", target: "http://x" }] });
			const r = runCli(["init"], dir);
			expect(r.status).toBe(0);
			expect(r.stdout).toContain("already exists");
			const raw = readFileSync(join(dir, "localdomain.config.json"), "utf-8");
			expect(raw).toContain("^x$");
		});
	});
});
