import type { IncomingMessage } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import { log } from "../logger.js";
import type { LocaldomainConfig } from "../config/schema.js";
import { resolveTarget } from "../config/resolver.js";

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

export function createWebSocketHandler(config: LocaldomainConfig) {
	const wss = new WebSocketServer({ noServer: true });

	wss.on("connection", (clientWs: WebSocket, req: IncomingMessage) => {
		const host = (req.headers.host ?? "").split(":")[0];
		const target = resolveTarget(host, config);

		if (!target) {
			clientWs.close(1011, "No route configured");
			return;
		}

		const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
		const wsUrl = new URL(url.pathname + url.search, target).href.replace(/^http/, "ws");

		const headers: Record<string, string> = {
			"x-forwarded-for": getClientIP(req),
			"x-forwarded-host": host,
			"x-real-ip": getClientIP(req),
		};
		const protocol = req.headers["sec-websocket-protocol"];
		if (protocol) headers["sec-websocket-protocol"] = typeof protocol === "string" ? protocol : protocol[0] ?? "";
		const origin = req.headers.origin;
		if (origin) headers["origin"] = typeof origin === "string" ? origin : origin[0] ?? "";

		const upstream = new WebSocket(wsUrl, { headers });

		upstream.on("open", () => log("WS", host, target, "OPEN"));
		upstream.on("message", (data: Buffer | ArrayBuffer | Buffer[]) => {
			try {
				clientWs.send(data);
			} catch (err) {
				console.error("WS error:", err);
			}
		});
		upstream.on("error", (err: Error) => console.error("WS upstream error:", err));
		upstream.on("close", (code: number, reason: Buffer) => {
			log("WS", host, target, `CLOSE(${code})`);
			try {
				clientWs.close(code, Buffer.isBuffer(reason) ? reason.toString() : String(reason));
			} catch {
				/* ignore */
			}
		});

		clientWs.on("message", (data: Buffer | ArrayBuffer | Buffer[]) => {
			if (upstream.readyState === 1) {
				try {
					upstream.send(data);
				} catch (err) {
					console.error("WS error:", err);
				}
			}
		});
		clientWs.on("close", (code: number, reason: Buffer) => {
			try {
				upstream.close(code, Buffer.isBuffer(reason) ? reason.toString() : String(reason));
			} catch {
				/* ignore */
			}
		});
		clientWs.on("error", (err: Error) => {
			console.error("WS client error:", err);
			try {
				upstream.close(1011);
			} catch {
				/* ignore */
			}
		});
	});

	return wss;
}
