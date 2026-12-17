"use client";

import * as React from "react";

import Image from "next/image";

import Autoplay from "embla-carousel-autoplay";

import {
	Carousel,
	type CarouselApi,
	CarouselContent,
	CarouselItem,
	CarouselNext,
	CarouselPrevious,
} from "@/components/ui/carousel";

import { WishlistToggleButton } from "@/features/wishlist/components/wishlist-toggle-button";
import { cn } from "@/lib/utils";

interface ProductGalleryProps {
	title: string;
	image: string;
	images?: string[];
	productId?: string;
	className?: string;
}

const thumbCarouselOpts = {
	containScroll: "keepSnaps" as const,
	dragFree: true,
	align: "start" as const,
};

const AUTOPLAY_DELAY_MS = 5000;

const mainCarouselOpts = {
	loop: true,
};

function usePrefersReducedMotion() {
	return React.useSyncExternalStore(
		(onStoreChange) => {
			const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
			mq.addEventListener("change", onStoreChange);
			return () => mq.removeEventListener("change", onStoreChange);
		},
		() => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
		() => false
	);
}

function useGallerySync(
	mainApi: CarouselApi | undefined,
	thumbApis: (CarouselApi | undefined)[]
) {
	const [selectedIndex, setSelectedIndex] = React.useState(0);

	const onSelect = React.useCallback(() => {
		if (!mainApi) return;
		const index = mainApi.selectedScrollSnap();
		setSelectedIndex(index);
		for (const thumbApi of thumbApis) {
			thumbApi?.scrollTo(index);
		}
	}, [mainApi, thumbApis]);

	React.useEffect(() => {
		if (!mainApi) return;
		onSelect();
		mainApi.on("reInit", onSelect);
		mainApi.on("select", onSelect);

		return () => {
			mainApi.off("reInit", onSelect);
			mainApi.off("select", onSelect);
		};
	}, [mainApi, onSelect]);

	const onThumbClick = React.useCallback(
		(index: number) => {
			if (!mainApi) return;
			mainApi.scrollTo(index);
		},
		[mainApi]
	);

	return { selectedIndex, onThumbClick };
}

interface ThumbnailCarouselProps {
	images: { src: string; alt: string }[];
	orientation: "horizontal" | "vertical";
	selectedIndex: number;
	onThumbClick: (index: number) => void;
	setApi: (api: CarouselApi) => void;
	className?: string;
}

function ThumbnailCarousel({
	images,
	orientation,
	selectedIndex,
	onThumbClick,
	setApi,
	className,
}: ThumbnailCarouselProps) {
	const isVertical = orientation === "vertical";

	return (
		<Carousel
			className={cn(
				"w-full",
				isVertical && "h-full **:data-[slot=carousel-content]:h-full",
				className
			)}
			opts={thumbCarouselOpts}
			orientation={orientation}
			setApi={setApi}
		>
			<CarouselContent className={cn(isVertical ? "-mt-1 flex-col" : "-ml-1")}>
				{images.map((img, index) => (
					<CarouselItem
						className={cn("basis-auto", isVertical ? "pt-1" : "pl-1")}
						key={img.src}
					>
						<button
							aria-current={selectedIndex === index ? "true" : undefined}
							aria-label={`View image ${index + 1} of ${images.length}`}
							className={cn(
								"relative overflow-hidden rounded-lg border-2 transition-all",
								isVertical ? "size-14" : "size-12",
								selectedIndex === index
									? "border-primary"
									: "border-stone-100 hover:border-primary/40"
							)}
							onClick={() => onThumbClick(index)}
							type="button"
						>
							<Image
								alt={img.alt}
								className="object-cover"
								fill
								sizes={isVertical ? "56px" : "48px"}
								src={img.src}
							/>
						</button>
					</CarouselItem>
				))}
			</CarouselContent>
		</Carousel>
	);
}

export function ProductGallery({
	title,
	image,
	images,
	productId,
	className,
}: ProductGalleryProps) {
	const prefersReducedMotion = usePrefersReducedMotion();
	const autoplayPlugin = React.useRef(
		Autoplay({
			delay: AUTOPLAY_DELAY_MS,
			playOnInit: false,
			stopOnInteraction: true,
			stopOnMouseEnter: true,
		})
	);

	const galleryImages = React.useMemo(() => {
		const rawList =
			images && images.length > 0
				? [...new Set([image, ...images])].filter(Boolean)
				: [image].filter(Boolean);

		return (rawList as string[]).map((src, index) => ({
			src,
			alt: index === 0 ? title : `${title} — image ${index + 1}`,
		}));
	}, [image, images, title]);

	const hasMultiple = galleryImages.length > 1;
	const [mainApi, setMainApi] = React.useState<CarouselApi>();
	const [mobileThumbsApi, setMobileThumbsApi] = React.useState<CarouselApi>();
	const [desktopThumbsApi, setDesktopThumbsApi] = React.useState<CarouselApi>();

	const thumbApis = React.useMemo(
		() => [mobileThumbsApi, desktopThumbsApi],
		[mobileThumbsApi, desktopThumbsApi]
	);

	const { selectedIndex, onThumbClick: scrollToSlide } = useGallerySync(
		mainApi,
		thumbApis
	);

	React.useEffect(() => {
		if (!mainApi || !hasMultiple) return;
		const autoplay = mainApi.plugins()?.autoplay;
		if (!autoplay) return;

		if (prefersReducedMotion) {
			autoplay.stop();
		} else {
			autoplay.play();
		}
	}, [mainApi, hasMultiple, prefersReducedMotion]);

	const onThumbClick = React.useCallback(
		(index: number) => {
			scrollToSlide(index);
			mainApi?.plugins()?.autoplay?.reset();
		},
		[scrollToSlide, mainApi]
	);

	if (!hasMultiple) {
		return (
			<div className={cn("lg:sticky lg:top-28", className)}>
				<div className="group relative flex aspect-4/5 items-center justify-center overflow-hidden rounded-xl border bg-card bg-muted/10">
					{galleryImages[0]?.src ? (
						<Image
							alt={title}
							className="object-contain transition-transform duration-700 group-hover:scale-[1.02]"
							fill
							priority
							sizes="(max-width: 1024px) 100vw, 38vw"
							src={galleryImages[0].src}
						/>
					) : (
						<span className="font-medium text-muted-foreground/50 text-sm">
							No Image
						</span>
					)}
					<WishlistToggleButton
						className="absolute top-4 right-4 z-10 size-11 rounded-full border bg-background/90 shadow-sm backdrop-blur-sm hover:bg-background"
						productId={productId?.toString()}
						size="md"
					/>
				</div>
			</div>
		);
	}

	const navButtonClass =
		"top-1/2 size-9 -translate-y-1/2 border-0 bg-white/90 shadow-md backdrop-blur-sm hover:bg-white disabled:opacity-40";

	return (
		<div className={cn("lg:sticky lg:top-28", className)}>
			{/* Mobile: horizontal thumbnail strip */}
			<div className="mb-3 md:hidden">
				<ThumbnailCarousel
					images={galleryImages}
					onThumbClick={onThumbClick}
					orientation="horizontal"
					selectedIndex={selectedIndex}
					setApi={setMobileThumbsApi}
				/>
			</div>

			<div className="grid gap-4 md:grid-cols-[3.5rem_minmax(0,1fr)] md:items-stretch">
				{/* Desktop: vertical thumbnail strip */}
				<div className="hidden min-h-0 md:block">
					<ThumbnailCarousel
						className="h-full"
						images={galleryImages}
						onThumbClick={onThumbClick}
						orientation="vertical"
						selectedIndex={selectedIndex}
						setApi={setDesktopThumbsApi}
					/>
				</div>

				{/* Main gallery */}
				<div className="relative min-w-0">
					<Carousel
						className="w-full"
						opts={mainCarouselOpts}
						plugins={[autoplayPlugin.current]}
						setApi={setMainApi}
					>
						<div className="relative aspect-4/5 overflow-hidden rounded-md border bg-card">
							<CarouselContent className="ml-0">
								{galleryImages.map((img, index) => (
									<CarouselItem
										className="basis-full pl-0"
										key={img.src}
									>
										<div className="group relative aspect-4/5 w-full overflow-hidden bg-card">
											<Image
												alt={img.alt}
												className="object-contain transition-transform duration-300 group-hover:scale-105"
												fill
												priority={index === 0}
												sizes="(max-width: 1024px) 100vw, 400px"
												src={img.src}
											/>
										</div>
									</CarouselItem>
								))}
							</CarouselContent>

							<WishlistToggleButton
								className="absolute top-3 right-3 z-10 size-10 rounded-full border border-border/60 bg-background/90 shadow-sm backdrop-blur-sm hover:bg-background"
								productId={productId?.toString()}
								size="md"
							/>

							<CarouselPrevious
								className={cn(navButtonClass, "left-2 md:left-3")}
								size="icon-sm"
								variant="outline"
							/>
							<CarouselNext
								className={cn(navButtonClass, "right-2 md:right-3")}
								size="icon-sm"
								variant="outline"
							/>
						</div>
					</Carousel>
				</div>
			</div>
		</div>
	);
}
