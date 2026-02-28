const c = {
	reset: "\x1b[0m",
	dim: "\x1b[2m",
	cyan: "\x1b[36m",
	green: "\x1b[32m",
	yellow: "\x1b[33m",
	red: "\x1b[31m",
	magenta: "\x1b[35m",
	bright: "\x1b[1m",
};

export function timestamp(): string {
	return new Date().toLocaleTimeString("en-US", { hour12: false });
}

export function log(
	type: string,
	host: string,
	target: string,
	status: number | string,
	path?: string,
	upstreamTime?: number,
	proxyTime?: number,
) {
	const statusColor =
		typeof status === "number"
			? status < 300
				? c.green
				: status < 400
					? c.yellow
					: c.red
			: c.dim;

	let timingStr = "";
	if (upstreamTime !== undefined && proxyTime !== undefined) {
		timingStr = ` ${c.dim}${upstreamTime.toFixed(0)}ms +${proxyTime.toFixed(0)}ms${c.reset}`;
	}

	console.log(
		`${c.dim}${timestamp()}${c.reset} ` +
			`${type.padEnd(6)} ` +
			`${host.padEnd(20)} ${c.dim}→${c.reset} ${target.padEnd(22)} ` +
			`${statusColor}${status}${c.reset}` +
			(path ? ` ${c.dim}${path}${c.reset}` : "") +
			timingStr,
	);
}

export { c };
