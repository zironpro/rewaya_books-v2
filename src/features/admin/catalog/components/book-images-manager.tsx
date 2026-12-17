"use client";

import * as React from "react";

import {
	ArrowLeft,
	ArrowRight,
	Image as ImageIcon,
	Plus,
	Star,
	X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface BookImagesManagerProps {
	images: string[];
	onChange?: (images: string[]) => void;
	readOnly?: boolean;
	title?: string;
}

export function BookImagesManager({
	images,
	onChange,
	readOnly = false,
	title = "Book",
}: BookImagesManagerProps) {
	const [isUploading, setIsUploading] = React.useState(false);
	const [imageUrlInput, setImageUrlInput] = React.useState("");
	const fileInputRef = React.useRef<HTMLInputElement>(null);

	const handleFilesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const files = Array.from(e.target.files || []);
		if (files.length === 0 || !onChange) return;

		setIsUploading(true);
		const uploadedUrls: string[] = [];

		try {
			for (const file of files) {
				const formData = new FormData();
				formData.append("file", file);

				const res = await fetch("/api/upload", {
					method: "POST",
					body: formData,
				});
				const data = await res.json();
				if (data.url) {
					uploadedUrls.push(data.url);
				} else {
					alert(data.error || `Upload failed for ${file.name}`);
				}
			}

			if (uploadedUrls.length > 0) {
				const merged = Array.from(new Set([...images, ...uploadedUrls]));
				onChange(merged);
			}
		} catch (error) {
			console.error("Upload error", error);
			alert("Upload failed");
		} finally {
			setIsUploading(false);
			if (fileInputRef.current) {
				fileInputRef.current.value = "";
			}
		}
	};

	const handleAddUrl = () => {
		const trimmed = imageUrlInput.trim();
		if (!trimmed || !onChange) return;
		if (!images.includes(trimmed)) {
			onChange([...images, trimmed]);
		}
		setImageUrlInput("");
	};

	const handleRemove = (index: number) => {
		if (!onChange) return;
		onChange(images.filter((_, i) => i !== index));
	};

	const handleMove = (index: number, direction: "left" | "right") => {
		if (!onChange) return;
		const target = direction === "left" ? index - 1 : index + 1;
		if (target < 0 || target >= images.length) return;
		const next = [...images];
		const [item] = next.splice(index, 1);
		next.splice(target, 0, item);
		onChange(next);
	};

	const handleSetCover = (index: number) => {
		if (!onChange || index === 0) return;
		const next = [...images];
		const [item] = next.splice(index, 1);
		next.unshift(item);
		onChange(next);
	};

	if (readOnly) {
		const cover = images[0];
		return (
			<div className="space-y-4">
				{cover ? (
					<div className="relative mx-auto aspect-[3/4] w-full max-w-[260px] overflow-hidden rounded-lg border border-slate-200 bg-slate-50 shadow-sm dark:border-slate-700 dark:bg-slate-800/50">
						<img
							alt={title}
							className="h-full w-full object-contain"
							src={cover}
						/>
						<Badge className="absolute top-2 left-2 text-[10px]">Cover</Badge>
					</div>
				) : (
					<div className="flex h-[260px] w-full flex-col items-center justify-center rounded-md bg-slate-50 text-slate-400 dark:bg-slate-800/50">
						<ImageIcon className="mb-2 h-10 w-10" />
						<span>No cover image</span>
					</div>
				)}

				{images.length > 1 && (
					<div className="space-y-2">
						<p className="font-semibold text-slate-500 text-xs uppercase">
							Gallery Images ({images.length})
						</p>
						<div className="grid grid-cols-4 gap-2">
							{images.map((src, idx) => (
								<div
									className="relative aspect-[3/4] overflow-hidden rounded-md border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800"
									key={src}
								>
									<img
										alt={`${title} ${idx + 1}`}
										className="h-full w-full object-cover"
										src={src}
									/>
								</div>
							))}
						</div>
					</div>
				)}
			</div>
		);
	}

	return (
		<div className="space-y-4">
			<div className="space-y-2">
				<Input
					accept="image/*"
					className="h-10 w-full cursor-pointer text-sm file:mr-4 file:rounded-full file:border-0 file:bg-primary/10 file:px-4 file:py-1 file:font-semibold file:text-primary file:text-xs hover:file:bg-primary/20"
					disabled={isUploading}
					multiple
					onChange={handleFilesUpload}
					ref={fileInputRef}
					type="file"
				/>
				<p className="text-slate-500 text-xs">
					Select one or multiple images. The first image is used as the main
					cover image.
				</p>
				{isUploading && (
					<div className="animate-pulse text-primary text-xs">
						Uploading image(s)...
					</div>
				)}
			</div>

			<div className="flex gap-2">
				<Input
					className="h-9 text-xs"
					onChange={(e) => setImageUrlInput(e.target.value)}
					onKeyDown={(e) => {
						if (e.key === "Enter") {
							e.preventDefault();
							handleAddUrl();
						}
					}}
					placeholder="Or paste image URL..."
					value={imageUrlInput}
				/>
				<Button
					className="h-9 shrink-0 gap-1 px-3 text-xs"
					disabled={!imageUrlInput.trim()}
					onClick={handleAddUrl}
					type="button"
					variant="outline"
				>
					<Plus className="h-3.5 w-3.5" /> Add
				</Button>
			</div>

			{images.length > 0 ? (
				<div className="grid grid-cols-2 gap-3">
					{images.map((src, index) => (
						<div
							className="group relative overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50"
							key={src}
						>
							<div className="relative aspect-[3/4] w-full">
								<img
									alt={`${title} preview ${index + 1}`}
									className="h-full w-full object-contain"
									src={src}
								/>
							</div>

							{index === 0 && (
								<Badge className="absolute top-1.5 left-1.5 px-1.5 py-0 text-[10px]">
									Cover
								</Badge>
							)}

							<button
								aria-label="Remove image"
								className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-red-600"
								onClick={() => handleRemove(index)}
								title="Remove image"
								type="button"
							>
								<X className="h-3.5 w-3.5" />
							</button>

							<div className="flex items-center justify-between border-slate-200 border-t bg-white px-1.5 py-1 dark:border-slate-700 dark:bg-slate-900">
								<div className="flex items-center gap-0.5">
									<button
										aria-label="Move left"
										className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
										disabled={index === 0}
										onClick={() => handleMove(index, "left")}
										title="Move earlier"
										type="button"
									>
										<ArrowLeft className="h-3.5 w-3.5" />
									</button>
									<button
										aria-label="Move right"
										className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
										disabled={index === images.length - 1}
										onClick={() => handleMove(index, "right")}
										title="Move later"
										type="button"
									>
										<ArrowRight className="h-3.5 w-3.5" />
									</button>
								</div>

								{index !== 0 && (
									<button
										className="flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-[10px] text-primary hover:bg-primary/10"
										onClick={() => handleSetCover(index)}
										title="Set as main cover image"
										type="button"
									>
										<Star className="h-3 w-3" /> Cover
									</button>
								)}
							</div>
						</div>
					))}
				</div>
			) : (
				<div className="flex h-[200px] w-full flex-col items-center justify-center rounded-lg border border-slate-300 border-dashed bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-800/50">
					<ImageIcon className="mb-2 h-8 w-8" />
					<span className="text-sm">No images uploaded</span>
				</div>
			)}
		</div>
	);
}
