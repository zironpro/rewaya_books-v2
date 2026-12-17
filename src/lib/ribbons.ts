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

/**
 * Sort products with the latest created books first, falling back to MongoDB ObjectId order.
 */
export function sortByNewest<T extends { id?: string; createdAt?: string | null }>(
	items: T[]
): T[] {
	return [...items].sort((a, b) => {
		const timeA = a.createdAt
			? Number(a.createdAt) || Date.parse(a.createdAt) || 0
			: 0;
		const timeB = b.createdAt
			? Number(b.createdAt) || Date.parse(b.createdAt) || 0
			: 0;
		if (timeB !== timeA) return timeB - timeA;
		return String(b.id || "").localeCompare(String(a.id || ""));
	});
}
