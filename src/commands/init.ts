import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { c } from "../logger.js";
import type { LocaldomainConfig } from "../config/schema.js";

const CONFIG_FILENAME = "localdomain.config.json";

function ask(rl: ReturnType<typeof createInterface>, q: string, def: string): Promise<string> {
	return new Promise((res) => {
		const prompt = def ? `${q} (${c.dim}${def}${c.reset}) ` : `${q} `;
		rl.question(prompt, (ans) => res(ans.trim() || def));
	});
}

const DEFAULT_CONFIG: LocaldomainConfig = {
	routes: [
		{ pattern: "^app\\.local$", target: "http://127.0.0.1:3000" },
		{ pattern: "^api\\.local$", target: "http://127.0.0.1:3002" },
	],
	defaultTarget: "http://127.0.0.1:3004",
	domains: ["app.local", "api.local"],
	certificates: {
		dir: "./certs",
		domains: ["*.local", "localhost"],
		autoGenerate: true,
	},
};

export async function runInit(configPath?: string, yes = false): Promise<void> {
	const path = configPath ?? resolve(process.cwd(), CONFIG_FILENAME);

	if (existsSync(path)) {
		console.log(`${c.dim}Config already exists: ${path}${c.reset}`);
		return;
	}

	let config: LocaldomainConfig;

	if (yes) {
		config = { ...DEFAULT_CONFIG };
	} else {
		const rl = createInterface({ input: process.stdin, output: process.stdout });
		const suffix = await ask(rl, "Local domain suffix (e.g. myapp.local)", "local");
		const firstTarget = await ask(
			rl,
			"First route target (e.g. http://localhost:3000)",
			"http://127.0.0.1:3000",
		);
		rl.close();

		const base = suffix.includes(".") ? suffix : `${suffix}.local`;
		config = {
			routes: [
				{ pattern: `^app\\.${base.replace(/\./g, "\\.")}$`, target: firstTarget },
			],
			defaultTarget: `http://127.0.0.1:3004`,
			domains: [`app.${base}`],
			certificates: {
				dir: "./certs",
				domains: [`*.${base}`, "localhost"],
				autoGenerate: true,
			},
		};
	}

	mkdirSync(resolve(path, ".."), { recursive: true });
	writeFileSync(path, JSON.stringify(config, null, 2) + "\n", "utf-8");
	console.log(`${c.dim}Config created: ${path}${c.reset}`);
	console.log(`${c.dim}→ localdomain add (routes)  localdomain start${c.reset}`);
}
