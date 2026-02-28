import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const DEFAULT_HOSTS_PATH =
	process.platform === "win32"
		? "C:\\Windows\\System32\\drivers\\etc\\hosts"
		: "/etc/hosts";

export function getHostsPath(): string {
	return process.env.LOCALDOMAIN_HOSTS_PATH ?? DEFAULT_HOSTS_PATH;
}

const MARKER_START = "localdomain-start";
const MARKER_END = "localdomain-end";

function projectId(projectPath: string): string {
	return createHash("sha256").update(projectPath).digest("hex").slice(0, 12);
}

function parseHosts(content: string, pid: string): { before: string; after: string; found: boolean } {
	const lines = content.split("\n");
	let startIdx = -1;
	let endIdx = -1;

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		if (line.includes(`${MARKER_START} ${pid}`)) startIdx = i;
		if (line.includes(`${MARKER_END} ${pid}`)) endIdx = i;
	}

	if (startIdx === -1 || endIdx === -1 || startIdx >= endIdx) {
		return { before: content, after: "", found: false };
	}

	const before = lines.slice(0, startIdx).join("\n");
	const after = lines.slice(endIdx + 1).join("\n");
	return { before, after, found: true };
}

export function buildHostsSection(domains: string[], pid: string): string {
	const entries = domains.map((d) => `127.0.0.1 ${d}`).join("\n");
	return `# ${MARKER_START} ${pid}\n${entries}\n# ${MARKER_END} ${pid}`;
}

export function getDomainsForHosts(config: { domains?: string[]; routes: { pattern: string; target: string }[] }): string[] {
	if (config.domains && config.domains.length > 0) {
		return config.domains;
	}
	const domains = new Set<string>();
	for (const route of config.routes) {
		try {
			const m = route.pattern.match(/^\^([^*+?]+)\$$/);
			if (m) {
				const p = m[1].replace(/\\./g, ".");
				if (p.includes(".") && /^[a-z0-9.-]+$/i.test(p)) {
					domains.add(p);
				}
			}
		} catch {
			/* skip */
		}
	}
	if (domains.size === 0) {
		domains.add("app.local");
		domains.add("api.local");
	}
	return [...domains];
}

export function readHosts(): string {
	return readFileSync(getHostsPath(), "utf-8");
}

export function writeHosts(content: string): void {
	writeFileSync(getHostsPath(), content, "utf-8");
}

export function addHostsSection(domains: string[], projectPath: string): void {
	const pid = projectId(projectPath);
	const content = readHosts();
	const { before, after } = parseHosts(content, pid);
	const section = buildHostsSection(domains, pid);
	const newContent = before.trimEnd() + "\n\n" + section + "\n" + after.trimStart();
	writeHosts(newContent);
}

export function removeHostsSection(projectPath: string): void {
	const newContent = prepareHostsWithoutSection(projectPath);
	if (newContent === null) return;
	writeHosts(newContent);
}

/** Returns hosts content with our section removed, or null if not found. Caller must write (e.g. via sudo). */
export function prepareHostsWithoutSection(projectPath: string): string | null {
	const pid = projectId(projectPath);
	const content = readHosts();
	const { before, after, found } = parseHosts(content, pid);
	if (!found) return null;
	return (before.trimEnd() + "\n" + after.trimStart()).replace(/\n{3,}/g, "\n\n");
}

export function needsSudo(): boolean {
	if (process.platform === "win32") return false;
	const uid = typeof process.getuid === "function" ? process.getuid() : -1;
	return uid !== 0;
}
