import { ShopView } from "@/features/shop/shop-view";
import { graphqlClient } from "@/lib/graphql-client";
import { hasRibbon } from "@/lib/ribbons";
import {
	GetCategoriesDocument,
	GetProductsDocument,
	GetProductsPaginatedDocument,
} from "@/types/graphql";

export const revalidate = 60;

interface ShopPageProps {
	searchParams: Promise<{
		q?: string;
		category?: string;
		ribbon?: string;
		page?: string;
		limit?: string;
		sort?: string;
		minPrice?: string;
		maxPrice?: string;
	}>;
}

export default async function ShopPage({ searchParams }: ShopPageProps) {
	const {
		q,
		category,
		ribbon,
		page,
		limit,
		sort,
		minPrice: _minPrice,
		maxPrice: _maxPrice,
	} = await searchParams;

	const currentPage = Math.max(1, Number.parseInt(page ?? "1", 10) || 1);
	const itemsPerPage = Math.max(1, Number.parseInt(limit ?? "25", 10) || 25);
	const _offset = (currentPage - 1) * itemsPerPage;

	let books: any[] = [];
	let categories: any[] = [];
	let totalCount = 0;
	let totalPages = 0;
	let categoryIdToSearch = category;
	const effectiveSort = sort || (category || ribbon ? "newest" : undefined);
	try {
		const [categoriesRes] = await Promise.all([
			graphqlClient.request(GetCategoriesDocument),
		]);
		categories = categoriesRes.categories || [];

		let matchedCategory = null;

		if (category) {
			const catLower = category.toLowerCase();
			matchedCategory = categories.find(
				(c) =>
					c.slug?.toLowerCase() === catLower ||
					c.name?.toLowerCase() === catLower ||
					c.id === category
			);

			if (matchedCategory) {
				categoryIdToSearch = matchedCategory.id;
			}
		}

		if (ribbon) {
			const allProductsRes = await graphqlClient.request(GetProductsDocument);
			const normalizedRibbon = ribbon.trim().toLowerCase();
			const ribbonTargets =
				normalizedRibbon === "new arrival" || normalizedRibbon === "new arrivals"
					? ["new arrival", "new arrivals"]
					: normalizedRibbon === "new title" || normalizedRibbon === "new titles"
						? ["new title", "new titles"]
						: normalizedRibbon === "sale" || normalizedRibbon === "on sale"
							? ["sale", "on sale"]
							: [normalizedRibbon];

			let filtered = (allProductsRes.products || []).filter(
				(p: any) => (p.stock ?? 0) > 0 && hasRibbon(p.ribbon, ribbonTargets)
			);

			if (categoryIdToSearch) {
				const catLower = categoryIdToSearch.toLowerCase();
				filtered = filtered.filter(
					(p: any) =>
						p.categoryId === categoryIdToSearch ||
						p.categorySlug?.toLowerCase() === catLower ||
						p.categoryName?.toLowerCase() === catLower ||
						p.categoryIds?.includes(categoryIdToSearch)
				);
			}

			if (q) {
				const qLower = q.toLowerCase();
				filtered = filtered.filter(
					(p: any) =>
						p.title?.toLowerCase().includes(qLower) ||
						p.author?.toLowerCase().includes(qLower) ||
						p.isbn?.toLowerCase() === qLower
				);
			}

			filtered.sort((a: any, b: any) => {
				if (effectiveSort === "price-asc") return (a.price || 0) - (b.price || 0);
				if (effectiveSort === "price-desc") return (b.price || 0) - (a.price || 0);
				if (effectiveSort === "title-asc")
					return (a.title || "").localeCompare(b.title || "");
				if (effectiveSort === "title-desc")
					return (b.title || "").localeCompare(a.title || "");
				const timeA = a.createdAt
					? Number(a.createdAt) || Date.parse(a.createdAt) || 0
					: 0;
				const timeB = b.createdAt
					? Number(b.createdAt) || Date.parse(b.createdAt) || 0
					: 0;
				return timeB - timeA;
			});

			books = filtered;
			totalCount = filtered.length;
			totalPages = 1;
		} else {
			const productsRes = await graphqlClient.request(
				GetProductsPaginatedDocument,
				{
					category: categoryIdToSearch || undefined,
					q: q || undefined,
					sort: effectiveSort,
					page: currentPage,
					limit: itemsPerPage,
				}
			);

			books = productsRes.productsPaginated?.items || [];
			totalCount = productsRes.productsPaginated?.totalCount || 0;
			totalPages = productsRes.productsPaginated?.totalPages || 0;
		}
	} catch (e) {
		console.error("Failed to fetch shop data", e);
	}

	return (
		<ShopView
			activeCategory={category}
			activeRibbon={ribbon}
			books={books}
			categories={categories}
			categoryIdToSearch={categoryIdToSearch}
			currentPage={currentPage}
			searchQuery={q}
			totalCount={totalCount}
			totalPages={totalPages}
		/>
	);
}
