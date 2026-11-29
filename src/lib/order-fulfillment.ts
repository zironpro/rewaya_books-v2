import mongoose from "mongoose";

import { Cart } from "@/lib/db/models/Cart";
import { Order } from "@/lib/db/models/Order";
import connectToDatabase from "@/lib/db/mongodb";
import { sendOrderConfirmationEmail } from "@/lib/email";

export async function fulfillOrder(
	orderId: string,
	stripeTransactionId?: string,
	options?: { cartId?: string }
) {
	try {
		await connectToDatabase();

		const query = mongoose.Types.ObjectId.isValid(orderId)
			? { _id: orderId }
			: { _id: orderId };

		const order = await Order.findOne(query);
		if (!order) {
			console.warn(`[Order Fulfillment] Order not found for ID: ${orderId}`);
			return null;
		}

		// Idempotent check: if already marked paid, return early
		if (order.isPaid) {
			console.log(`[Order Fulfillment] Order ${orderId} already fulfilled.`);
			return order;
		}

		order.isPaid = true;
		if (stripeTransactionId) {
			order.stripeTransactionId = stripeTransactionId;
		}
		await order.save();
		console.log(`[Order Fulfillment] Marked order ${orderId} as paid.`);

		// 1. Decrement Stock
		try {
			const { Product } = await import("@/lib/db/models/Product");
			for (const item of order.items) {
				const pId = item.productId || item._id;
				if (pId) {
					await Product.findByIdAndUpdate(pId, {
						$inc: { stock: -item.quantity },
					}).catch((err) =>
						console.error(`Failed to update stock for product ${pId}:`, err)
					);
				}
			}
		} catch (stockErr) {
			console.error("[Order Fulfillment] Stock decrement error:", stockErr);
		}

		// 2. Generate and Upload Invoice
		try {
			const { generateAndUploadInvoice } = await import("@/lib/invoice");
			const invoiceData = await generateAndUploadInvoice(order);
			order.invoiceUrl = invoiceData.url;
			order.invoiceNumber = invoiceData.invoiceNumber;
			await order.save();
		} catch (invoiceErr) {
			console.error("[Order Fulfillment] Failed to generate invoice:", invoiceErr);
		}

		// 3. Clear Cart
		try {
			const cartId = options?.cartId;
			if (
				cartId &&
				mongoose.Types.ObjectId.isValid(cartId) &&
				!cartId.toString().startsWith("guest_cart")
			) {
				await Cart.findByIdAndUpdate(cartId, {
					$set: { lineItems: [], summary: { total: 0 } },
				});
			} else if (order.userId && mongoose.Types.ObjectId.isValid(order.userId)) {
				await Cart.findOneAndUpdate(
					{ userId: order.userId },
					{ $set: { lineItems: [], summary: { total: 0 } } }
				);
			}
		} catch (cartErr) {
			console.error("[Order Fulfillment] Failed to clear DB cart:", cartErr);
		}

		// 4. Send Order Confirmation Email
		try {
			await sendOrderConfirmationEmail(order, order.email);
		} catch (emailErr) {
			console.error("[Order Fulfillment] Failed to send email:", emailErr);
		}

		return order;
	} catch (error) {
		console.error("[Order Fulfillment] Critical fulfillment error:", error);
		throw error;
	}
}
