import { findConfigPath, loadConfig } from "../config/loader.js";
import { writeConfig } from "../config/writer.js";
import { c } from "../logger.js";

export function runRemove(pattern: string, configPath?: string): void {
	const path = findConfigPath(configPath);
	if (!path) {
		console.error(`${c.red}No config found. Run localdomain init first.${c.reset}`);
		process.exit(1);
	}

	const config = loadConfig(path);

	const idx = config.routes.findIndex((r) => r.pattern === pattern);
	if (idx === -1) {
		console.error(`${c.dim}No route found for pattern: ${pattern}${c.reset}`);
		process.exit(1);
	}

	config.routes.splice(idx, 1);
	writeConfig(path, config);
	console.log(`${c.dim}Removed: ${pattern}${c.reset}`);
}
