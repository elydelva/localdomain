import { describe, it, expect, beforeAll, afterAll } from "vitest";
import http from "node:http";
import { createServers } from "../../src/server/index";
import type { LocaldomainConfig } from "../../src/config/schema";

describe("proxy integration", () => {
	let upstream: http.Server;
	let upstreamPort: number;

	beforeAll(async () => {
		upstream = http.createServer((_req, res) => {
			res.writeHead(200, { "Content-Type": "text/plain" });
			res.end("upstream-ok");
		});
		upstreamPort = await new Promise<number>((resolve) => {
			upstream.listen(0, () => {
				const addr = upstream.address();
				resolve(typeof addr === "object" && addr ? addr.port : 0);
			});
		});
	});

	afterAll(() => {
		return new Promise<void>((resolve) => upstream.close(() => resolve()));
	});

	it("proxies request to upstream and returns 200", async () => {
		const config: LocaldomainConfig = {
			routes: [{ pattern: "^app\\.local$", target: `http://127.0.0.1:${upstreamPort}` }],
		};
		const { httpServer } = createServers(config, { enabled: false });

		const proxyPort = await new Promise<number>((resolve) => {
			httpServer.listen(0, () => {
				const addr = httpServer.address();
				resolve(typeof addr === "object" && addr ? addr.port : 0);
			});
		});

		try {
			const res = await new Promise<{ status: number; body: string; xProxiedBy: string | string[] | undefined }>((resolve, reject) => {
				const req = http.request(
					{ host: "127.0.0.1", port: proxyPort, path: "/", method: "GET", headers: { Host: "app.local" } },
					(res) => {
						let body = "";
						res.on("data", (c) => (body += c));
						res.on("end", () =>
							resolve({
								status: res.statusCode ?? 0,
								body,
								xProxiedBy: res.headers["x-proxied-by"],
							}),
						);
					},
				);
				req.on("error", reject);
				req.end();
			});
			expect(res.status).toBe(200);
			expect(res.body).toBe("upstream-ok");
			expect(res.xProxiedBy).toBe("localdomain");
		} finally {
			await new Promise<void>((r) => httpServer.close(() => r()));
		}
	});

	it("returns 502 for unknown host", async () => {
		const config: LocaldomainConfig = {
			routes: [{ pattern: "^app\\.local$", target: `http://127.0.0.1:${upstreamPort}` }],
		};
		const { httpServer } = createServers(config, { enabled: false });

		const proxyPort = await new Promise<number>((resolve) => {
			httpServer.listen(0, () => {
				const addr = httpServer.address();
				resolve(typeof addr === "object" && addr ? addr.port : 0);
			});
		});

		try {
			const status = await new Promise<number>((resolve, reject) => {
				const req = http.request(
					{ host: "127.0.0.1", port: proxyPort, path: "/", method: "GET", headers: { Host: "unknown.local" } },
					(res) => resolve(res.statusCode ?? 0),
				);
				req.on("error", reject);
				req.end();
			});
			expect(status).toBe(502);
		} finally {
			await new Promise<void>((r) => httpServer.close(() => r()));
		}
	});
});
