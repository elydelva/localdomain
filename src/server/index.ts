import http from "node:http";
import https from "node:https";
import type { LocaldomainConfig } from "../config/schema.js";
import { proxyHTTP } from "./http-proxy.js";
import { createWebSocketHandler } from "./websocket.js";
import type { TLSConfig } from "../certs/manager.js";
import { c, log } from "../logger.js";

function formatRoutes(config: LocaldomainConfig): string {
	return config.routes
		.map((r) => `  ${r.pattern} ${c.dim}→${c.reset} ${r.target}`)
		.join("\n");
}

export function createServers(
	config: LocaldomainConfig,
	tls: TLSConfig,
	onShutdown?: () => void,
): { httpServer: http.Server; httpsServer?: https.Server } {
	const wss = createWebSocketHandler(config);

	function handleRequest(
		req: http.IncomingMessage,
		res: http.ServerResponse,
		redirectToHTTPS = false,
	): void {
		const host = (req.headers.host ?? "").split(":")[0];

		if (redirectToHTTPS && tls.enabled) {
			const url = req.url ?? "/";
			const httpsUrl = `https://${host}${url}`;
			log("REDIR", host, "HTTPS", 301, url);
			res.writeHead(301, { Location: httpsUrl });
			res.end();
			return;
		}

		const upgrade = req.headers.upgrade?.toLowerCase();
		if (upgrade === "websocket") {
			wss.handleUpgrade(
				req,
				req.socket,
				Buffer.alloc(0),
				(ws: import("ws").WebSocket) => {
					wss.emit("connection", ws, req);
				},
			);
			return;
		}

		proxyHTTP(req, res, config);
	}

	let httpsServer: https.Server | undefined;

	if (tls.enabled && tls.cert && tls.key) {
		httpsServer = https.createServer(
			{ cert: tls.cert, key: tls.key },
			(req, res) => handleRequest(req, res, false),
		);

		httpsServer.on("upgrade", (req, socket, head) => {
			wss.handleUpgrade(req, socket, head, (ws: import("ws").WebSocket) => {
				wss.emit("connection", ws, req);
			});
		});
	}

	const httpServer = http.createServer((req, res) =>
		handleRequest(req, res, tls.enabled),
	);

	httpServer.on("upgrade", (req, socket, head) => {
		if (!tls.enabled) {
			wss.handleUpgrade(req, socket, head, (ws: import("ws").WebSocket) => {
				wss.emit("connection", ws, req);
			});
		}
	});

	const routesList = formatRoutes(config);
	const defaultLine = config.defaultTarget
		? `  ${c.dim}(default)${c.reset} → ${config.defaultTarget}`
		: "";

	if (tls.enabled) {
		console.log(`
${c.dim}localdomain${c.reset}  Reverse Proxy HTTPS
${c.dim}Port 443${c.reset} (HTTPS)  ${c.dim}Port 80${c.reset} (HTTP → redirect)

Routes:
${routesList}
${defaultLine}

${c.dim}✓ Connection pooling (50/host)  ✓ upstream + proxy timing${c.reset}
`);
	} else {
		console.log(`
${c.dim}localdomain${c.reset}  Reverse Proxy HTTP

Routes:
${routesList}
${defaultLine}

${c.dim}✓ Connection pooling (50/host)  ✓ upstream + proxy timing${c.reset}
`);
	}

	return { httpServer, httpsServer };
}
