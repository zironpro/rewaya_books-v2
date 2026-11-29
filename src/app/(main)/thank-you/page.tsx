import Link from "next/link";

import { auth } from "@/auth";
import { Button } from "@/components/ui/button";

import { ClearCartEffect } from "@/features/cart/components/clear-cart-effect";
import { Order } from "@/lib/db/models/Order";
import connectToDatabase from "@/lib/db/mongodb";
import { fulfillOrder } from "@/lib/order-fulfillment";
import { stripe } from "@/lib/stripe";

export default async function ThankYouPage({
	searchParams,
}: {
	searchParams: Promise<{ orderId?: string; session_id?: string }>;
}) {
	const { orderId, session_id } = await searchParams;
	let confirmedOrderId = orderId;

	// Check if this is a return from Stripe checkout
	if (session_id) {
		try {
			const stripeSession = await stripe.checkout.sessions.retrieve(session_id);

			if (stripeSession.payment_status === "paid") {
				const targetOrderId = orderId || stripeSession.metadata?.orderId;
				const transactionId =
					(stripeSession.payment_intent as string) || stripeSession.id;

				if (targetOrderId) {
					await fulfillOrder(targetOrderId, transactionId, {
						cartId: stripeSession.metadata?.cartId,
					});
					confirmedOrderId = targetOrderId;
				} else {
					await connectToDatabase();
					const existing = await Order.findOne({
						$or: [
							{ stripeTransactionId: stripeSession.id },
							{ stripeTransactionId: stripeSession.payment_intent },
						],
					});
					if (existing) {
						await fulfillOrder(existing._id.toString(), transactionId, {
							cartId: stripeSession.metadata?.cartId,
						});
						confirmedOrderId = existing._id.toString();
					}
				}
			}
		} catch (error) {
			console.error("[Thank You Page] Error verifying Stripe session:", error);
		}
	}

	let userSession = null;
	try {
		userSession = await auth();
	} catch (e) {
		console.warn("[Thank You Page] Error reading auth session:", e);
	}

	return (
		<main className="container grow py-24 text-center">
			<ClearCartEffect />
			<div className="mx-auto max-w-lg rounded-2xl border border-stone-200/80 bg-white p-8 shadow-sm dark:border-stone-800 dark:bg-stone-900">
				<div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
					<svg
						className="h-8 w-8"
						fill="none"
						stroke="currentColor"
						strokeWidth="2"
						viewBox="0 0 24 24"
					>
						<path
							d="M5 13l4 4L19 7"
							strokeLinecap="round"
							strokeLinejoin="round"
						/>
					</svg>
				</div>
				<h1 className="font-serif text-3xl text-secondary dark:text-white">
					Thank you for your order!
				</h1>
				<p className="mt-3 text-muted-foreground">
					Your order has been received and is being processed. We appreciate your
					trust in Rewaya Books.
				</p>

				{confirmedOrderId ? (
					<div className="mt-6 rounded-lg bg-stone-50 p-4 dark:bg-stone-800/60">
						<p className="text-muted-foreground text-xs uppercase tracking-wider">
							Order Reference
						</p>
						<p className="mt-1 font-mono font-bold text-lg text-primary">
							{confirmedOrderId}
						</p>
					</div>
				) : null}

				<div className="mt-8 flex flex-wrap justify-center gap-3">
					<Button asChild>
						<Link href="/shop">Continue shopping</Link>
					</Button>
					{userSession?.user ? (
						<Button asChild variant="outline">
							<Link href="/profile/orders">View orders</Link>
						</Button>
					) : (
						<Button asChild variant="outline">
							<Link href={`/login?returnUrl=/profile/orders`}>
								Log in to view order
							</Link>
						</Button>
					)}
				</div>
			</div>
		</main>
	);
}
