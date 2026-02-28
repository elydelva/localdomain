export interface RouteConfig {
	pattern: string;
	target: string;
}

export interface CertificatesConfig {
	dir: string;
	domains: string[];
	autoGenerate: boolean;
}

export interface LocaldomainConfig {
	routes: RouteConfig[];
	defaultTarget?: string;
	domains?: string[];
	certificates?: CertificatesConfig;
}

export const DEFAULT_CERTIFICATES: CertificatesConfig = {
	dir: "./certs",
	domains: ["*.local", "localhost"],
	autoGenerate: true,
};
