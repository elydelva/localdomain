import { describe, it, expect } from "vitest";
import { resolveTarget } from "../../../src/config/resolver.js";
import type { LocaldomainConfig } from "../../../src/config/schema.js";

describe("resolveTarget", () => {
	const baseConfig: LocaldomainConfig = {
		routes: [
			{ pattern: "^app\\.local$", target: "http://127.0.0.1:3000" },
			{ pattern: "^api\\.local$", target: "http://127.0.0.1:3002" },
			{ pattern: "^(.+)\\.myproject\\.local$", target: "http://127.0.0.1:3004" },
		],
		defaultTarget: "http://127.0.0.1:9999",
	};

	it("returns target for exact route match", () => {
		expect(resolveTarget("app.local", baseConfig)).toBe("http://127.0.0.1:3000");
		expect(resolveTarget("api.local", baseConfig)).toBe("http://127.0.0.1:3002");
	});

	it("first matching route wins", () => {
		const config: LocaldomainConfig = {
			routes: [
				{ pattern: ".*", target: "http://first" },
				{ pattern: "^app\\.local$", target: "http://second" },
			],
		};
		expect(resolveTarget("app.local", config)).toBe("http://first");
	});

	it("skips invalid regex and continues", () => {
		const config: LocaldomainConfig = {
			routes: [
				{ pattern: "[invalid", target: "http://bad" },
				{ pattern: "^app\\.local$", target: "http://127.0.0.1:3000" },
			],
		};
		expect(resolveTarget("app.local", config)).toBe("http://127.0.0.1:3000");
	});

	it("returns defaultTarget when no route matches", () => {
		expect(resolveTarget("unknown.local", baseConfig)).toBe("http://127.0.0.1:9999");
	});

	it("strips port from host", () => {
		expect(resolveTarget("app.local:443", baseConfig)).toBe("http://127.0.0.1:3000");
	});

	it("returns null for empty host", () => {
		expect(resolveTarget("", baseConfig)).toBe(null);
		expect(resolveTarget(":443", baseConfig)).toBe(null);
	});

	it("returns null when no match and no defaultTarget", () => {
		const config: LocaldomainConfig = {
			routes: [{ pattern: "^exact\\.local$", target: "http://x" }],
		};
		expect(resolveTarget("other.local", config)).toBe(null);
	});

	it("matches regex with capture groups", () => {
		expect(resolveTarget("foo.myproject.local", baseConfig)).toBe("http://127.0.0.1:3004");
	});
});
