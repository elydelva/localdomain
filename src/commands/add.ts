import { findConfigPath, loadConfig } from "../config/loader.js";
import { writeConfig } from "../config/writer.js";
import { c } from "../logger.js";

export function runAdd(pattern: string, target: string, configPath?: string): void {
	const path = findConfigPath(configPath);
	if (!path) {
		console.error(`${c.red}No config found. Run localdomain init first.${c.reset}`);
		process.exit(1);
	}

	const config = loadConfig(path);

	const exists = config.routes.some((r) => r.pattern === pattern);
	if (exists) {
		console.error(`${c.dim}Route already exists: ${pattern}${c.reset}`);
		process.exit(1);
	}

	config.routes.push({ pattern, target });
	writeConfig(path, config);
	console.log(`${c.dim}Added: ${pattern} → ${target}${c.reset}`);
}
