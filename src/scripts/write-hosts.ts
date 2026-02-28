#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";

const HOSTS_PATH = process.platform === "win32"
	? "C:\\Windows\\System32\\drivers\\etc\\hosts"
	: "/etc/hosts";

const path = process.argv[2];
if (!path) {
	console.error("Usage: write-hosts <path-to-new-hosts-content>");
	process.exit(1);
}

const content = readFileSync(path, "utf-8");
writeFileSync(HOSTS_PATH, content, "utf-8");
