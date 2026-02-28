import type { LocaldomainConfig } from "./schema.js";

export function resolveTarget(host: string, config: LocaldomainConfig): string | null {
	const cleanHost = host.split(":")[0];
	if (!cleanHost) return null;

	for (const { pattern, target } of config.routes) {
		try {
			const re = new RegExp(pattern);
			if (re.test(cleanHost)) return target;
		} catch {
			continue;
		}
	}

	return config.defaultTarget ?? null;
}
