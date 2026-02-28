import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { findConfigPath, loadConfig } from "../config/loader.js";
import { ensureCertificates } from "../certs/manager.js";
import {
	addHostsSection,
	getDomainsForHosts,
	getHostsPath,
	needsSudo,
	prepareHostsWithoutSection,
	removeHostsSection,
} from "../hosts/manager.js";
import { createServers } from "../server/index.js";
import { destroyAgents } from "../server/agents.js";
import { c } from "../logger.js";

const CONFIG_DIR = process.cwd();

export async function runStart(opts: {
	configPath?: string;
	noHosts?: boolean;
	httpOnly?: boolean;
	port?: number;
}): Promise<void> {
	const path = findConfigPath(opts.configPath);
	if (!path) {
		console.error(`${c.red}No config found. Run localdomain init first.${c.reset}`);
		process.exit(1);
	}

	const config = loadConfig(path);
	const configDir = join(path, "..");
	const certConfig = config.certificates ?? {
		dir: "./certs",
		domains: ["*.local", "localhost"],
		autoGenerate: true,
	};
	const certDir = join(configDir, certConfig.dir);

	let tls: { enabled: boolean; cert?: string; key?: string } = { enabled: false };
	if (!opts.httpOnly) {
		tls = await ensureCertificates(
			certDir,
			certConfig.domains,
			certConfig.autoGenerate,
		);
	} else {
		console.log(`${c.dim}HTTP-only mode (no TLS)${c.reset}`);
	}

	const doHosts = !opts.noHosts;
	let hostsApplied = false;

	if (doHosts) {
		const domains = getDomainsForHosts(config);
		if (needsSudo()) {
			const pid = createHash("sha256").update(configDir).digest("hex").slice(0, 12);
			const content = readFileSync(getHostsPath(), "utf-8");
			const lines = content.split("\n");
			let startIdx = -1;
			let endIdx = -1;
			for (let i = 0; i < lines.length; i++) {
				if (lines[i].includes(`localdomain-start ${pid}`)) startIdx = i;
				if (lines[i].includes(`localdomain-end ${pid}`)) endIdx = i;
			}
			const before = startIdx >= 0 && endIdx >= 0 ? lines.slice(0, startIdx).join("\n") : content;
			const after = startIdx >= 0 && endIdx >= 0 ? lines.slice(endIdx + 1).join("\n") : "";
			const section =
				`# localdomain-start ${pid}\n` +
				domains.map((d) => `127.0.0.1 ${d}`).join("\n") +
				`\n# localdomain-end ${pid}`;
			const newContent = before.trimEnd() + "\n\n" + section + "\n" + after.trimStart();

			const tmpDir = mkdtempSync(join(tmpdir(), "localdomain-"));
			const tmpFile = join(tmpDir, "hosts");
			writeFileSync(tmpFile, newContent, "utf-8");

			const baseDir = join(fileURLToPath(import.meta.url), "..");
			const scriptPath = join(baseDir, "..", "scripts", "write-hosts.js");
			if (!existsSync(scriptPath)) {
				console.error(`${c.red}To edit /etc/hosts, run: sudo localdomain start${c.reset}`);
				process.exit(1);
			}

			await new Promise<void>((resolve, reject) => {
				const child = spawn("sudo", ["node", scriptPath, tmpFile], { stdio: "inherit" });
				child.on("close", (code) => {
					if (code === 0) {
						hostsApplied = true;
						resolve();
					} else {
						reject(new Error(`sudo exited with code ${code}`));
					}
				});
			});
		} else {
			try {
				addHostsSection(domains, configDir);
				hostsApplied = true;
			} catch (err) {
				console.error(`${c.red}Cannot write to ${getHostsPath()}. Try: sudo localdomain start${c.reset}`);
				process.exit(1);
			}
		}
	}

	startServers(config, tls, configDir, hostsApplied ? configDir : undefined, opts.port);
}

function startServers(
	config: Awaited<ReturnType<typeof loadConfig>>,
	tls: { enabled: boolean; cert?: string; key?: string },
	configDir: string,
	hostsProjectPath?: string,
	port?: number,
): void {
	const { httpServer, httpsServer } = createServers(config, tls);

	const cleanup = () => {
		console.log(`\n${c.dim}Stopping proxy...${c.reset}`);
		destroyAgents();
		if (hostsProjectPath) {
			try {
				if (needsSudo()) {
					const newContent = prepareHostsWithoutSection(hostsProjectPath);
					if (newContent !== null) {
						const tmpDir = mkdtempSync(join(tmpdir(), "localdomain-"));
						const tmpFile = join(tmpDir, "hosts");
						writeFileSync(tmpFile, newContent, "utf-8");
						const baseDir = join(fileURLToPath(import.meta.url), "..");
						const scriptPath = join(baseDir, "..", "scripts", "write-hosts.js");
						spawnSync("sudo", ["node", scriptPath, tmpFile], { stdio: "inherit" });
					}
				} else {
					removeHostsSection(hostsProjectPath);
				}
			} catch (err) {
				console.error(`${c.dim}Could not remove hosts section: ${(err as Error).message}${c.reset}`);
			}
		}
		httpServer.close();
		httpsServer?.close();
		process.exit(0);
	};

	process.on("SIGINT", cleanup);
	process.on("SIGTERM", cleanup);

	const httpPort = port ?? 80;
	const httpsPort = port != null ? port + 1 : 443;
	httpServer.listen(httpPort, () => {
		if (httpsServer && !port) {
			httpsServer.listen(httpsPort);
		}
	});
}
