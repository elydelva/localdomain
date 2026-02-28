#!/usr/bin/env node
import { program } from "commander";
import { runInit } from "./commands/init.js";
import { runStart } from "./commands/start.js";
import { runAdd } from "./commands/add.js";
import { runRemove } from "./commands/remove.js";
import { runList } from "./commands/list.js";

program
	.name("localdomain")
	.description("Local reverse proxy with domain and certificate management")
	.version("1.0.0");

program
	.command("init")
	.description("Initialize config with quick onboarding")
	.option("-y, --yes", "Use defaults without prompts")
	.option("-c, --config <path>", "Path to config file")
	.action(async (opts) => {
		await runInit(opts.config, opts.yes);
	});

program
	.command("start")
	.description("Start proxy (ports 80/443)")
	.option("-c, --config <path>", "Path to localdomain.config.json")
	.option("--no-hosts", "Do not modify /etc/hosts")
	.option("--http-only", "No TLS, port 80 only")
	.option("-p, --port <number>", "HTTP port (for testing)", (v) => parseInt(v, 10))
	.action(async (opts) => {
		await runStart({
			configPath: opts.config,
			noHosts: opts.hosts === false,
			httpOnly: opts.httpOnly,
			port: opts.port,
		});
	});

program
	.command("add <pattern> <target>")
	.description("Add a route (regex → URL)")
	.option("-c, --config <path>", "Path to config file")
	.action((pattern, target, opts) => {
		runAdd(pattern, target, opts.config);
	});

program
	.command("remove <pattern>")
	.description("Remove a route by pattern")
	.option("-c, --config <path>", "Path to config file")
	.action((pattern, opts) => {
		runRemove(pattern, opts.config);
	});

program
	.command("list")
	.description("List configured routes")
	.option("-c, --config <path>", "Path to config file")
	.action((opts) => {
		runList(opts.config);
	});

program.parse();
