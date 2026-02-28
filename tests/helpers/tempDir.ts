import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

export function withTempDir<T>(fn: (dir: string) => T): T {
	const dir = mkdtempSync(join(tmpdir(), "localdomain-test-"));
	try {
		return fn(dir);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

export function createTestConfig(dir: string, config: object): string {
	const path = join(dir, "localdomain.config.json");
	writeFileSync(path, JSON.stringify(config, null, 2) + "\n", "utf-8");
	return path;
}
