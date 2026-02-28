import { findConfigPath, loadConfig } from "../config/loader.js";
import { c } from "../logger.js";

export function runList(configPath?: string): void {
	const path = findConfigPath(configPath);
	if (!path) {
		console.error(`${c.red}No config found. Run localdomain init first.${c.reset}`);
		process.exit(1);
	}

	const config = loadConfig(path);

	if (config.routes.length === 0) {
		console.log(`${c.dim}No routes configured.${c.reset}`);
		return;
	}

	console.log(`${c.dim}Routes${c.reset}\n`);
	for (const r of config.routes) {
		console.log(`  ${r.pattern} ${c.dim}→${c.reset} ${r.target}`);
	}
	if (config.defaultTarget) {
		console.log(`  ${c.dim}(default) → ${config.defaultTarget}${c.reset}`);
	}
	if (config.domains?.length) {
		console.log(`\n${c.dim}Domains:${c.reset} ${config.domains.join(", ")}`);
	}
}
