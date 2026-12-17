import { HomepageView } from "@/features/home/homepage-view";
import { graphqlClient } from "@/lib/graphql-client";
import { hasRibbon } from "@/lib/ribbons";
import {
	GetBundlesDocument,
	GetCategoriesDocument,
	GetHeroBannersDocument,
	GetProductsDocument,
} from "@/types/graphql";

export const revalidate = 60;

export default async function Home() {
	let products: any[] = [];
	let bundles: any[] = [];
	let categories: any[] = [];
	let banners: any[] = [];

	try {
		const [productsRes, bundlesRes, categoriesRes, bannersRes] =
			await Promise.all([
				graphqlClient.request(GetProductsDocument),
				graphqlClient.request(GetBundlesDocument),
				graphqlClient.request(GetCategoriesDocument),
				graphqlClient.request(GetHeroBannersDocument),
			]);
		products = productsRes.products || [];

		// Hide out of stock products on frontend
		products = products.filter((p: any) => p.stock > 0);

		bundles = bundlesRes.bundles || [];
		categories = categoriesRes.categories || [];
		banners = (bannersRes.heroBanners || [])
			.filter((b: any) => b.enabled !== false)
			.sort((a: any, b: any) => (a.sortOrder || 0) - (b.sortOrder || 0));
	} catch (e) {
		console.error("Failed to fetch homepage data", e);
	}

	const byNewest = (list: any[]) =>
		[...list].sort((a, b) => {
			const timeA = a.createdAt ? Number(a.createdAt) || Date.parse(a.createdAt) || 0 : 0;
			const timeB = b.createdAt ? Number(b.createdAt) || Date.parse(b.createdAt) || 0 : 0;
			return timeB - timeA;
		});

	const newArrivalBooks = byNewest(
		products.filter((p: any) =>
			hasRibbon(p.ribbon, ["new arrival", "new arrivals"])
		)
	).slice(0, 12);

	const newTitleBooks = byNewest(
		products.filter((p: any) =>
			hasRibbon(p.ribbon, ["new title", "new titles"])
		)
	).slice(0, 12);

	const saleBooks = byNewest(
		products.filter((p: any) => hasRibbon(p.ribbon, ["sale", "on sale"]))
	).slice(0, 12);

	const sections = [
		{
			sectionKey: "new-arrivals",
			title: "Top Picks",
			subtitle: "Our best selection",
			href: "/shop",
			books: products.slice(0, 8),
		},
		...(newArrivalBooks.length > 0
			? [
					{
						sectionKey: "ribbon-new-arrival",
						title: "New Arrivals",
						subtitle: "New Arrival",
						href: "/shop?ribbon=NEW%20ARRIVAL",
						books: newArrivalBooks,
					},
				]
			: []),
		...(newTitleBooks.length > 0
			? [
					{
						sectionKey: "ribbon-new-title",
						title: "New Titles",
						subtitle: "New Title",
						href: "/shop?ribbon=NEW%20TITLE",
						books: newTitleBooks,
					},
				]
			: []),
		...(saleBooks.length > 0
			? [
					{
						sectionKey: "ribbon-sale",
						title: "On Sale",
						subtitle: "Sale",
						href: "/shop?ribbon=SALE",
						books: saleBooks,
					},
				]
			: []),
	];

	// Filter and sort active categories
	const activeCategories = categories
		.filter((cat: any) => cat.status !== "Hidden" && cat.status !== "Draft")
		.sort((a: any, b: any) => (a.sort || 0) - (b.sort || 0));

	return (
		<HomepageView
			banners={banners}
			bundles={bundles}
			categories={activeCategories}
			sections={sections}
		/>
	);
}
