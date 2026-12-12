import mongoose from "mongoose";
import { NextResponse } from "next/server";

import { Cart } from "@/lib/db/models/Cart";
import { Order } from "@/lib/db/models/Order";
import connectToDatabase from "@/lib/db/mongodb";
import {
	sendOrderCancelledEmail,
	sendOrderPaymentFailedEmail,
} from "@/lib/email";
import { fulfillOrder } from "@/lib/order-fulfillment";
import { stripe } from "@/lib/stripe";

export async function POST(req: Request) {
	const body = await req.text();
	const sig = req.headers.get("stripe-signature") as string;
	const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET as string;

	let event;

	try {
		event = stripe.webhooks.constructEvent(body, sig, endpointSecret);
	} catch (err: any) {
		console.error("Webhook signature verification failed:", err.message);
		return NextResponse.json({ error: "Webhook Error" }, { status: 400 });
	}

	// 1. Checkout Session Completed (Payment Succeeded)
	if (event.type === "checkout.session.completed") {
		const session = event.data.object as any;

		try {
			await connectToDatabase();

			const orderId = session.metadata?.orderId;
			const cartId = session.metadata?.cartId;
			const transactionId = (session.payment_intent as string) || session.id;

			// Direct fulfillment via metadata orderId
			if (orderId) {
				const fulfilled = await fulfillOrder(orderId, transactionId, { cartId });
				if (fulfilled) {
					console.log(`[Stripe Webhook] Successfully fulfilled order ${orderId}`);
					return NextResponse.json({ received: true, orderId });
				}
			}

			// Fallback: Search by Stripe session / transaction ID
			const existingOrder = await Order.findOne({
				$or: [
					{ stripeTransactionId: session.id },
					{ stripeTransactionId: session.payment_intent },
				],
			});

			if (existingOrder) {
				await fulfillOrder(existingOrder._id.toString(), transactionId, { cartId });
				console.log(
					`[Stripe Webhook] Fulfilled order ${existingOrder._id} via transaction ID lookup`
				);
				return NextResponse.json({
					received: true,
					orderId: existingOrder._id.toString(),
				});
			}

			// Fallback: If pre-created order wasn't found, construct from cart
			if (
				cartId &&
				mongoose.Types.ObjectId.isValid(cartId) &&
				!cartId.startsWith("guest_cart")
			) {
				const cart = await Cart.findById(cartId).lean();
				if (cart && cart.lineItems && cart.lineItems.length > 0) {
					const items = cart.lineItems.map((item: any) => ({
						productId: item.isBundle ? undefined : item.productId || item._id,
						bundleId: item.isBundle ? item.productId || item._id : undefined,
						title: item.title,
						price:
							typeof item.price === "object"
								? Number(item.price.amount || 0)
								: Number(item.price || 0),
						quantity: item.quantity,
					}));

					const userId = session.metadata?.userId;
					const newOrder = new Order({
						userId:
							userId && mongoose.Types.ObjectId.isValid(userId)
								? userId
								: undefined,
						email:
							session.customer_details?.email ||
							session.customer_email ||
							"guest@example.com",
						status: "PENDING",
						items,
						total: session.amount_total ? session.amount_total / 100 : 0,
						shippingCost: session.metadata?.s_cost
							? Number(session.metadata.s_cost)
							: 0,
						taxAmount: session.metadata?.s_tax
							? Number(session.metadata.s_tax)
							: 0,
						couponCode: session.metadata?.s_coupon || undefined,
						discountAmount: session.metadata?.s_discount
							? Number(session.metadata.s_discount)
							: 0,
						paymentMethod: "Stripe",
						shippingMethod: session.metadata?.s_method || "standard",
						isPaid: true,
						stripeTransactionId: transactionId,
						shippingAddress: {
							firstName:
								session.metadata?.s_first ||
								session.customer_details?.name?.split(" ")[0] ||
								"Unknown",
							lastName:
								session.metadata?.s_last ||
								session.customer_details?.name?.split(" ").slice(1).join(" ") ||
								"Unknown",
							addressLine1:
								session.metadata?.s_line1 ||
								session.customer_details?.address?.line1 ||
								"Unknown",
							addressLine2:
								session.metadata?.s_line2 ||
								session.customer_details?.address?.line2 ||
								"",
							city:
								session.metadata?.s_city ||
								session.customer_details?.address?.city ||
								"Unknown",
							state:
								session.metadata?.s_state ||
								session.customer_details?.address?.state ||
								"Unknown",
							postalCode:
								session.metadata?.s_postal ||
								session.customer_details?.address?.postal_code ||
								"",
							country:
								session.metadata?.s_country ||
								session.customer_details?.address?.country ||
								"UAE",
							phone:
								session.metadata?.s_phone ||
								session.customer_details?.phone ||
								"",
						},
					});

					await newOrder.save();
					await fulfillOrder(newOrder._id.toString(), transactionId, { cartId });
					console.log(
						`[Stripe Webhook] Created and fulfilled fallback order ${newOrder._id}`
					);
				}
			}
		} catch (error) {
			console.error("[Stripe Webhook] Error processing checkout.session.completed:", error);
			return NextResponse.json({ error: "Processing failed" }, { status: 500 });
		}
	}

	// 2. Payment Intent Failed (Card declined, funds, timeout)
	if (event.type === "payment_intent.payment_failed") {
		const paymentIntent = event.data.object as any;
		try {
			await connectToDatabase();
			const orderId = paymentIntent.metadata?.orderId;
			let order = orderId ? await Order.findById(orderId) : null;
			if (!order) {
				order = await Order.findOne({
					$or: [
						{ stripeTransactionId: paymentIntent.id },
						{ stripeTransactionId: paymentIntent.metadata?.sessionId },
					],
				});
			}

			if (order) {
				order.status = "FAILED";
				order.isPaid = false;
				await order.save();

				const failureMessage =
					paymentIntent.last_payment_error?.message ||
					"Payment could not be completed with the provided card.";

				if (order.email) {
					await sendOrderPaymentFailedEmail(order, order.email, failureMessage);
				}
				console.log(
					`[Stripe Webhook] Marked order ${order._id} as FAILED and sent notification.`
				);
			}
		} catch (err) {
			console.error("[Stripe Webhook] Error handling payment failure:", err);
		}
	}

	// 3. Checkout Session Async Payment Failed
	if (event.type === "checkout.session.async_payment_failed") {
		const session = event.data.object as any;
		try {
			await connectToDatabase();
			const orderId = session.metadata?.orderId;
			let order = orderId ? await Order.findById(orderId) : null;
			if (!order) {
				order = await Order.findOne({
					$or: [
						{ stripeTransactionId: session.id },
						{ stripeTransactionId: session.payment_intent },
					],
				});
			}

			if (order) {
				order.status = "FAILED";
				order.isPaid = false;
				await order.save();

				if (order.email) {
					await sendOrderPaymentFailedEmail(
						order,
						order.email,
						"Your payment was declined or could not be completed."
					);
				}
				console.log(
					`[Stripe Webhook] Async payment failed for order ${order._id}, email sent.`
				);
			}
		} catch (err) {
			console.error("[Stripe Webhook] Error handling async payment failure:", err);
		}
	}

	// 4. Charge Refunded
	if (event.type === "charge.refunded") {
		const charge = event.data.object as any;
		try {
			await connectToDatabase();
			const paymentIntentId = charge.payment_intent;
			if (paymentIntentId) {
				const order = await Order.findOne({ stripeTransactionId: paymentIntentId });
				if (order && order.status !== "CANCELLED") {
					order.status = "CANCELLED";
					await order.save();
					if (order.email) {
						await sendOrderCancelledEmail(
							order,
							order.email,
							"Payment refunded via Stripe"
						);
					}
					console.log(
						`[Stripe Webhook] Order ${order._id} cancelled and refund email sent.`
					);
				}
			}
		} catch (err) {
			console.error("[Stripe Webhook] Error handling charge refund:", err);
		}
	}

	return NextResponse.json({ received: true });
}
