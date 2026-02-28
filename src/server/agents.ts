import http from "node:http";
import https from "node:https";

export const httpAgent = new http.Agent({
	keepAlive: true,
	keepAliveMsecs: 30000,
	maxSockets: 50,
	maxFreeSockets: 10,
	timeout: 60000,
});

export const httpsAgent = new https.Agent({
	keepAlive: true,
	keepAliveMsecs: 30000,
	maxSockets: 50,
	maxFreeSockets: 10,
	timeout: 60000,
	rejectUnauthorized: false,
});

export function destroyAgents(): void {
	httpAgent.destroy();
	httpsAgent.destroy();
}
