import { existsSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { LocaldomainConfig } from "./schema.js";
import { DEFAULT_CERTIFICATES } from "./schema.js";

const CONFIG_FILENAME = "localdomain.config.json";

function findConfigDir(start: string): string | null {
	let dir = resolve(start);
	const root = resolve(dir, "..");
	while (dir !== root) {
		const candidate = resolve(dir, CONFIG_FILENAME);
		if (existsSync(candidate)) return dir;
		dir = dirname(dir);
	}
	const cwdCandidate = resolve(process.cwd(), CONFIG_FILENAME);
	if (existsSync(cwdCandidate)) return process.cwd();
	return null;
}

export function findConfigPath(customPath?: string): string | null {
	if (customPath) {
		const p = resolve(process.cwd(), customPath);
		return existsSync(p) ? p : null;
	}
	const dir = findConfigDir(process.cwd());
	return dir ? resolve(dir, CONFIG_FILENAME) : null;
}

export function loadConfig(configPath: string): LocaldomainConfig {
	const raw = readFileSync(configPath, "utf-8");
	let data: unknown;
	try {
		data = JSON.parse(raw);
	} catch (err) {
		throw new Error(`Invalid JSON in ${configPath}: ${err}`);
	}

	if (!data || typeof data !== "object") {
		throw new Error("Config must be an object");
	}

	const obj = data as Record<string, unknown>;
	const routes = obj.routes;
	if (!Array.isArray(routes)) {
		throw new Error("Config must have a 'routes' array");
	}

	const config: LocaldomainConfig = {
		routes: routes.map((r) => {
			if (!r || typeof r !== "object") throw new Error("Invalid route");
			const route = r as Record<string, unknown>;
			const pattern = route.pattern;
			const target = route.target;
			if (typeof pattern !== "string" || typeof target !== "string") {
				throw new Error("Each route must have pattern (string) and target (string)");
			}
			return { pattern, target };
		}),
		defaultTarget:
			typeof obj.defaultTarget === "string" ? obj.defaultTarget : undefined,
		domains: Array.isArray(obj.domains)
			? obj.domains.filter((d): d is string => typeof d === "string")
			: undefined,
	};

	if (obj.certificates && typeof obj.certificates === "object") {
		const cert = obj.certificates as Record<string, unknown>;
		config.certificates = {
			dir: typeof cert.dir === "string" ? cert.dir : DEFAULT_CERTIFICATES.dir,
			domains: Array.isArray(cert.domains)
				? cert.domains.filter((d): d is string => typeof d === "string")
				: DEFAULT_CERTIFICATES.domains,
			autoGenerate:
				typeof cert.autoGenerate === "boolean"
					? cert.autoGenerate
					: DEFAULT_CERTIFICATES.autoGenerate,
		};
	} else {
		config.certificates = { ...DEFAULT_CERTIFICATES };
	}

	return config;
}
