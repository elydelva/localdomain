import { describe, it, expect, afterEach } from "vitest";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import {
	buildHostsSection,
	getDomainsForHosts,
	addHostsSection,
	removeHostsSection,
	getHostsPath,
	readHosts,
} from "../../../src/hosts/manager.js";
import { withTempDir } from "../../helpers/tempDir.js";

describe("buildHostsSection", () => {
	it("produces correct format with markers", () => {
		const section = buildHostsSection(["app.local", "api.local"], "abc123");
		expect(section).toContain("# localdomain-start abc123");
		expect(section).toContain("# localdomain-end abc123");
		expect(section).toContain("127.0.0.1 app.local");
		expect(section).toContain("127.0.0.1 api.local");
	});
});

describe("getDomainsForHosts", () => {
	it("uses config.domains when present", () => {
		const config = {
			domains: ["custom.local", "other.local"],
			routes: [] as { pattern: string; target: string }[],
		};
		expect(getDomainsForHosts(config)).toEqual(["custom.local", "other.local"]);
	});

	it("extracts from simple regex patterns", () => {
		const config = {
			routes: [
				{ pattern: "^app\\.local$", target: "http://x" },
				{ pattern: "^api\\.local$", target: "http://y" },
			],
		};
		expect(getDomainsForHosts(config)).toContain("app.local");
		expect(getDomainsForHosts(config)).toContain("api.local");
	});

	it("falls back to app.local and api.local when no extraction", () => {
		const config = {
			routes: [
				{ pattern: ".*", target: "http://x" },
				{ pattern: "^.+\\..+$", target: "http://y" },
			],
		};
		const domains = getDomainsForHosts(config);
		expect(domains).toContain("app.local");
		expect(domains).toContain("api.local");
	});
});

describe("addHostsSection / removeHostsSection", () => {
	const origEnv = process.env.LOCALDOMAIN_HOSTS_PATH;

	afterEach(() => {
		if (origEnv !== undefined) {
			process.env.LOCALDOMAIN_HOSTS_PATH = origEnv;
		} else {
			delete process.env.LOCALDOMAIN_HOSTS_PATH;
		}
	});

	it("adds section and removes it", () => {
		withTempDir((dir) => {
			const hostsFile = join(dir, "hosts");
			writeFileSync(hostsFile, "127.0.0.1 localhost\n", "utf-8");
			process.env.LOCALDOMAIN_HOSTS_PATH = hostsFile;

			const projectPath = join(dir, "project");
			addHostsSection(["test.local"], projectPath);

			const content = readHosts();
			expect(content).toContain("127.0.0.1 test.local");
			expect(content).toContain("localdomain-start");
			expect(content).toContain("127.0.0.1 localhost");

			removeHostsSection(projectPath);

			const afterRemove = readHosts();
			expect(afterRemove).not.toContain("127.0.0.1 test.local");
			expect(afterRemove).toContain("127.0.0.1 localhost");
		});
	});

	it("updates existing section on add", () => {
		withTempDir((dir) => {
			const hostsFile = join(dir, "hosts");
			writeFileSync(hostsFile, "127.0.0.1 localhost\n", "utf-8");
			process.env.LOCALDOMAIN_HOSTS_PATH = hostsFile;

			const projectPath = join(dir, "project");
			addHostsSection(["a.local"], projectPath);
			addHostsSection(["a.local", "b.local"], projectPath);

			const content = readHosts();
			expect(content).toContain("127.0.0.1 a.local");
			expect(content).toContain("127.0.0.1 b.local");
		});
	});
});

describe("getHostsPath", () => {
	const origEnv = process.env.LOCALDOMAIN_HOSTS_PATH;

	afterEach(() => {
		if (origEnv !== undefined) {
			process.env.LOCALDOMAIN_HOSTS_PATH = origEnv;
		} else {
			delete process.env.LOCALDOMAIN_HOSTS_PATH;
		}
	});

	it("returns env path when LOCALDOMAIN_HOSTS_PATH is set", () => {
		process.env.LOCALDOMAIN_HOSTS_PATH = "/custom/hosts";
		expect(getHostsPath()).toBe("/custom/hosts");
	});

	it("returns default when env not set", () => {
		delete process.env.LOCALDOMAIN_HOSTS_PATH;
		const path = getHostsPath();
		expect(path).toBeDefined();
		expect(path.length).toBeGreaterThan(0);
	});
});
