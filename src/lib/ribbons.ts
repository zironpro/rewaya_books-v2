/**
 * Parse a comma-separated ribbon string (e.g. "NEW ARRIVAL, SALE") into trimmed tokens.
 */
export function parseRibbons(ribbon?: string | null): string[] {
	if (!ribbon) return [];
	return ribbon
		.split(",")
		.map((r) => r.trim())
		.filter(Boolean);
}

/**
 * Check whether a comma-separated ribbon field contains any of the target ribbon names (case-insensitive).
 */
export function hasRibbon(
	ribbon: string | null | undefined,
	targets: string[]
): boolean {
	const tokens = parseRibbons(ribbon);
	if (tokens.length === 0) return false;
	const normalizedTargets = new Set(targets.map((t) => t.trim().toLowerCase()));
	return tokens.some((token) => normalizedTargets.has(token.toLowerCase()));
}

/**
 * Format a ribbon token into a clean title-cased label for UI badges.
 */
export function formatRibbonLabel(token: string): string {
	const normalized = token.trim().toLowerCase();
	if (normalized === "new arrival" || normalized === "new arrivals") {
		return "New Arrival";
	}
	if (normalized === "new title" || normalized === "new titles") {
		return "New Title";
	}
	if (normalized === "sale" || normalized === "on sale") {
		return "Sale";
	}
	if (normalized === "best seller" || normalized === "best sellers") {
		return "Best Seller";
	}
	if (normalized === "new seller") {
		return "New Seller";
	}
	return token
		.trim()
		.split(/\s+/)
		.map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
		.join(" ");
}
