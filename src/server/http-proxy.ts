import type { IncomingMessage, ServerResponse } from "node:http";
import type { RequestOptions } from "node:https";
import http from "node:http";
import https from "node:https";
import { httpAgent, httpsAgent } from "./agents.js";
import { BLOCKED_HEADERS } from "../constants.js";
import { c, log } from "../logger.js";
import type { LocaldomainConfig } from "../config/schema.js";
import { resolveTarget } from "../config/resolver.js";

function generateRequestId(): string {
	return (
		(crypto as Crypto).randomUUID?.() ??
		`${Date.now()}-${Math.random().toString(36).slice(2, 11)}`
	);
}

function getClientIP(req: IncomingMessage): string {
	const forwarded = req.headers["x-forwarded-for"];
	if (forwarded) {
		const first = (typeof forwarded === "string" ? forwarded : forwarded[0])?.split(",")[0]?.trim();
		if (first) return first;
	}
	const real = req.headers["x-real-ip"];
	if (real) return typeof real === "string" ? real : real[0] ?? "127.0.0.1";
	return "127.0.0.1";
}

export function proxyHTTP(
	req: IncomingMessage,
	res: ServerResponse,
	config: LocaldomainConfig,
): void {
	const startTime = performance.now();
	const host = (req.headers.host ?? "").split(":")[0];
	const target = resolveTarget(host, config);

	if (!target) {
		log("ERROR", host, "???", 502, req.url);
		res.writeHead(502, { "Content-Type": "text/plain" });
		res.end(`No route configured for: ${host}`);
		return;
	}

	const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
	const upstream = new URL(url.pathname + url.search, target);
	const isHTTPS = upstream.protocol === "https:";

	const headers: Record<string, string> = {};
	const blocked = new Set(BLOCKED_HEADERS);
	for (const [key, value] of Object.entries(req.headers)) {
		if (value === undefined) continue;
		const lower = key.toLowerCase();
		if (!blocked.has(lower)) headers[key] = Array.isArray(value) ? value.join(", ") : value;
	}

	const clientIP = getClientIP(req);
	const requestId = (req.headers["x-request-id"] as string) ?? generateRequestId();
	const existingFF = req.headers["x-forwarded-for"];
	headers["x-forwarded-for"] = existingFF ? `${existingFF}, ${clientIP}` : clientIP;
	headers["x-forwarded-host"] = host;
	headers["x-forwarded-proto"] = url.protocol.slice(0, -1);
	headers["x-forwarded-port"] = url.port || (url.protocol === "https:" ? "443" : "80");
	headers["x-real-ip"] = clientIP;
	headers["x-request-id"] = requestId;
	headers["x-original-uri"] = url.pathname + url.search;
	headers["x-original-host"] = host;
	headers["x-scheme"] = url.protocol.slice(0, -1);
	headers["true-client-ip"] = clientIP;
	const via = req.headers.via;
	headers["via"] = via ? `${via}, 1.1 proxy` : "1.1 proxy";

	const opts: RequestOptions = {
		method: req.method,
		headers,
		agent: isHTTPS ? httpsAgent : httpAgent,
	};

	const proxyReq = (isHTTPS ? https : http).request(upstream, opts, (proxyRes) => {
		const headerStartTime = performance.now();
		const respHeaders: Record<string, string> = {};
		for (const [key, value] of Object.entries(proxyRes.headers)) {
			if (value === undefined) continue;
			const lower = key.toLowerCase();
			if (!blocked.has(lower)) {
				respHeaders[key] = Array.isArray(value) ? value.join(", ") : value;
			}
		}
		respHeaders["x-proxied-by"] = "localdomain";
		respHeaders["x-cache-status"] = "MISS";
		respHeaders["server"] = "localdomain";

		const upstreamTime = performance.now() - startTime;
		const proxyTime = performance.now() - headerStartTime;

		log(
			host,
			target,
			req.method ?? "GET",
			proxyRes.statusCode ?? 502,
			url.pathname,
			upstreamTime,
			proxyTime,
		);

		res.writeHead(proxyRes.statusCode ?? 502, proxyRes.statusMessage, respHeaders);
		proxyRes.pipe(res);
	});

	proxyReq.on("error", (err) => {
		const totalTime = performance.now() - startTime;
		console.error(`${c.red}Proxy error (${totalTime.toFixed(0)}ms):${c.reset}`, err);
		log("ERROR", host, target, 502, url.pathname);
		if (!res.headersSent) {
			res.writeHead(502, { "Content-Type": "text/plain" });
			res.end(`Upstream error: ${err}`);
		}
	});

	if (req.method !== "GET" && req.method !== "HEAD") {
		req.pipe(proxyReq);
	} else {
		proxyReq.end();
	}
}
