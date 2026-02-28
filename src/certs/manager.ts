import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createCA, createCert } from "mkcert";
import { c } from "../logger.js";

export interface TLSConfig {
	enabled: boolean;
	cert?: string;
	key?: string;
}

export async function ensureCertificates(
	certDir: string,
	domains: string[],
	autoGenerate: boolean,
): Promise<TLSConfig> {
	const certPath = resolve(certDir, "cert.pem");
	const keyPath = resolve(certDir, "key.pem");

	if (existsSync(certPath) && existsSync(keyPath)) {
		try {
			const cert = readFileSync(certPath, "utf-8");
			const key = readFileSync(keyPath, "utf-8");
			if (
				cert.includes("BEGIN CERTIFICATE") &&
				(key.includes("BEGIN PRIVATE KEY") || key.includes("BEGIN RSA PRIVATE KEY"))
			) {
				if (process.platform !== "darwin") {
					console.log(
						`${c.dim}Non-macOS: certs not in system trust store. Accept manually in browser.${c.reset}`,
					);
				}
				return { enabled: true, cert, key };
			}
		} catch {
			/* fall through to generate */
		}
	}

	if (!autoGenerate) {
		return { enabled: false };
	}

	if (process.platform !== "darwin") {
		console.log(
			`${c.dim}Non-macOS: certs not in system trust store. Accept manually in browser.${c.reset}`,
		);
	}

	if (!existsSync(certDir)) {
		mkdirSync(certDir, { recursive: true });
	}

	const ca = await createCA({
		organization: "localdomain CA",
		countryCode: "US",
		state: "Local",
		locality: "Development",
		validity: 825, // ~2 years
	});

	const expandedDomains: string[] = [];
	for (const d of domains) {
		if (d.startsWith("*.")) {
			expandedDomains.push("localhost", d, d.slice(2));
		} else {
			expandedDomains.push(d);
		}
	}
	const uniqueDomains = [...new Set(expandedDomains)].filter(Boolean);

	const cert = await createCert({
		ca: { key: ca.key, cert: ca.cert },
		domains: uniqueDomains.length > 0 ? uniqueDomains : ["localhost"],
		validity: 825,
	});

	writeFileSync(certPath, cert.cert + ca.cert, "utf-8");
	writeFileSync(keyPath, cert.key, "utf-8");

	console.log(`${c.dim}Certificates generated: ${certDir}${c.reset}`);
	return { enabled: true, cert: cert.cert + ca.cert, key: cert.key };
}
