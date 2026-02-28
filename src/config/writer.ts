import { writeFileSync } from "node:fs";
import type { LocaldomainConfig } from "./schema.js";

export function writeConfig(configPath: string, config: LocaldomainConfig): void {
	const json = JSON.stringify(config, null, 2);
	writeFileSync(configPath, json + "\n", "utf-8");
}
