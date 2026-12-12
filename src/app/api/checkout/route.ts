import { NextResponse } from "next/server";
import mongoose from "mongoose";

import { auth } from "@/auth";
import { Cart } from "@/lib/db/models/Cart";
import { Coupon } from "@/lib/db/models/Coupon";
import { Order } from "@/lib/db/models/Order";
import { ShippingConfig } from "@/lib/db/models/ShippingConfig";
import { TaxConfig } from "@/lib/db/models/TaxConfig";
import { User } from "@/lib/db/models/User";
import connectToDatabase from "@/lib/db/mongodb";
import { sendOrderConfirmationEmail } from "@/lib/email";
import { stripe } from "@/lib/stripe";

export async function POST(request: Request) {
	try {
		const session = await auth();
		const userId = session?.user?.id;
		const authEmail = session?.user?.email;

		const body = await request.json();
		const {
			cartId,
			guestLineItems,
			paymentMethod,
			shippingMethod,
			shippingAddress,
			contact,
			couponCode,
		} = body;

		if (!process.env.STRIPE_SECRET_KEY) {
			return NextResponse.json(
				{
					error:
						"Stripe API key is not configured. Please add STRIPE_SECRET_KEY to your .env.local file.",
				},
				{ status: 500 }
			);
		}

		if (!cartId && !userId && (!guestLineItems || guestLineItems.length === 0)) {
			return NextResponse.json(
				{ error: "Missing cart ID or user session" },
				{ status: 400 }
			);
		}

		await connectToDatabase();

		let cart: any = { lineItems: [], _id: "guest_cart_" + Date.now() };

		if (userId || cartId) {
			const query = userId ? { userId } : { _id: cartId };
			const dbCart = await Cart.findOne(query).lean();
			if (dbCart) {
				cart = dbCart;
			}
		} else if (guestLineItems && guestLineItems.length > 0) {
			const { Product } = await import("@/lib/db/models/Product");
			
			const verifiedLineItems = [];
			for (const item of guestLineItems) {
				const productId = item.productId || item._id;
				if (!item.isBundle && !item.bundleSlug) {
					const product = await Product.findById(productId).lean();
					if (product) {
						verifiedLineItems.push({
							...item,
							price: product.price || 0,
							title: product.title || item.title || "Product",
						});
					}
				} else {
					verifiedLineItems.push(item);
				}
			}
			cart.lineItems = verifiedLineItems;
		}

		if (!cart || !cart.lineItems || cart.lineItems.length === 0) {
			return NextResponse.json({ error: "Cart is empty" }, { status: 400 });
		}

		// Save the shipping address to the User model if user is logged in
		if (userId && shippingAddress) {
			await User.findByIdAndUpdate(userId, {
				$set: {
					phone: contact?.phone,
					shippingAddress: {
						firstName: shippingAddress.firstName,
						lastName: shippingAddress.lastName,
						addressLine1: shippingAddress.addressLine1,
						addressLine2: shippingAddress.addressLine2,
						city: shippingAddress.city,
						state: shippingAddress.state,
						postalCode: shippingAddress.postalCode,
						country: shippingAddress.country,
					},
				},
			});
		}

		const origin =
			process.env.NEXTAUTH_URL ||
			process.env.AUTH_URL ||
			request.headers.get("origin") ||
			"https://rewayabooks.com";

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

		const baseCartTotal = items.reduce(
			(acc: number, item: any) => acc + item.price * item.quantity,
			0
		);

		let cartTotal = baseCartTotal;
		let appliedCouponDoc = null;

		if (couponCode) {
			const coupon = await Coupon.findOne({ code: couponCode.toUpperCase() });
			if (coupon && coupon.status === "Active") {
				const isExpired =
					coupon.expiryDate && new Date(coupon.expiryDate) < new Date();
				const isLimitReached =
					coupon.maxUses && coupon.usedCount >= coupon.maxUses;
				const isMinMet =
					!coupon.minPurchase || baseCartTotal >= coupon.minPurchase;

				let isFirstOrderMet = true;
				if (coupon.isFirstOrder) {
					const existingOrder = await Order.findOne({ email: contact?.email || authEmail || "guest@example.com" }).lean();
					if (existingOrder) {
						isFirstOrderMet = false;
					}
				}

				if (!isExpired && !isLimitReached && isMinMet && isFirstOrderMet) {
					appliedCouponDoc = coupon;
					if (coupon.discountType === "percentage") {
						cartTotal = Math.max(
							0,
							baseCartTotal - baseCartTotal * (coupon.discountAmount / 100)
						);
					} else {
						cartTotal = Math.max(0, baseCartTotal - coupon.discountAmount);
					}
				}
			}
		}

		let shippingCost = 0;
		let codFee = 0;
		const country = shippingAddress?.country || "UAE";
		const shippingConfigs = await ShippingConfig.find({
			status: "Active",
		}).lean();
		if (shippingConfigs && shippingConfigs.length > 0) {
			const matchedConfig = shippingConfigs.find(
				(c: any) =>
					c.countries.includes(country) ||
					c.countries.includes("*") ||
					c.countries.includes("Worldwide")
			);
			if (matchedConfig) {
				codFee = matchedConfig.codFee || 0;
				let standardCost = matchedConfig.standardFee || 0;
				if (
					matchedConfig.isFreeDeliveryEnabled &&
					matchedConfig.freeThreshold > 0 &&
					cartTotal >= matchedConfig.freeThreshold
				) {
					standardCost = 0;
				}

				if (shippingMethod === "express" && matchedConfig.isExpressEnabled) {
					shippingCost = matchedConfig.expressFee || 0;
				} else {
					shippingCost = standardCost;
				}
			}
		}

		// 3. Calculate Tax Cost
		const taxConfigs = await TaxConfig.find({ status: "Active" });
		let taxCost = 0;
		let taxName = "Tax";

		if (taxConfigs.length > 0) {
			const matchedTax = taxConfigs.find(
				(t: any) =>
					t.region === country ||
					t.region === "Worldwide" ||
					t.region === "Global"
			);
			if (matchedTax) {
				taxName = matchedTax.name;
				const amountToTax = matchedTax.appliedToShipping
					? cartTotal + shippingCost
					: cartTotal;
				taxCost = amountToTax * (matchedTax.rate / 100);
			}
		}

		// Handle COD
		if (paymentMethod === "cod") {
			const total = cartTotal + shippingCost + taxCost + codFee;

			const newOrder = new Order({
				userId: (userId && mongoose.Types.ObjectId.isValid(userId)) ? userId : undefined,
				email: contact?.email || authEmail || "guest@example.com",
				status: "PENDING",
				items,
				total,
				shippingCost,
				taxAmount: taxCost,
				couponCode: appliedCouponDoc?.code,
				discountAmount: baseCartTotal - cartTotal,
				paymentMethod: "COD",
				shippingMethod: shippingMethod === "express" ? "express" : "standard",
				isPaid: false,
				shippingAddress: {
					firstName: shippingAddress?.firstName || "Unknown",
					lastName: shippingAddress?.lastName || "Unknown",
					addressLine1: shippingAddress?.addressLine1 || "Unknown",
					addressLine2: shippingAddress?.addressLine2 || "",
					city: shippingAddress?.city || "Unknown",
					state: shippingAddress?.state || "Unknown",
					postalCode: shippingAddress?.postalCode || "",
					country: shippingAddress?.country || "UAE",
					phone: contact?.phone || "",
				},
			});

			await newOrder.save();

			// Reduce stock
			const { Product } = await import("@/lib/db/models/Product");
			for (const item of items) {
				if (item.productId) {
					await Product.findByIdAndUpdate(item.productId, {
						$inc: { stock: -item.quantity },
					});
				}
			}

			// Generate Invoice
			try {
				const { generateAndUploadInvoice } = await import("@/lib/invoice");
				const invoiceData = await generateAndUploadInvoice(newOrder);
				newOrder.invoiceUrl = invoiceData.url;
				newOrder.invoiceNumber = invoiceData.invoiceNumber;
				await newOrder.save();
			} catch (err) {
				console.error("Failed to generate invoice for COD order:", err);
			}

			// Increment coupon usage if used
			if (appliedCouponDoc) {
				appliedCouponDoc.usedCount += 1;
				await appliedCouponDoc.save();
			}

			// Clear the user's cart if it's a DB cart
			if (cart._id && !cart._id.toString().startsWith("guest_cart")) {
				await Cart.findByIdAndUpdate(cart._id, {
					$set: { lineItems: [], summary: { total: 0 } },
				});
			}

			// Send confirmation email (must await so Next.js doesn't kill the request)
			await sendOrderConfirmationEmail(newOrder, newOrder.email).catch(console.error);

			return NextResponse.json({
				url: `${origin}/thank-you?orderId=${newOrder._id.toString()}`,
				orderId: newOrder._id.toString(),
			});
		}

		// Handle Stripe
		const line_items = cart.lineItems.map((item: any) => ({
			price_data: {
				currency: "aed",
				product_data: {
					name: item.title,
				},
				unit_amount: Math.round(
					(typeof item.price === "object"
						? Number(item.price.amount || 0)
						: Number(item.price || 0)) * 100
				),
			},
			quantity: item.quantity,
		}));

		if (shippingCost > 0) {
			line_items.push({
				price_data: {
					currency: "aed",
					product_data: {
						name:
							shippingMethod === "express"
								? "Express Shipping"
								: "Standard Shipping",
					},
					unit_amount: Math.round(shippingCost * 100),
				},
				quantity: 1,
			});
		}

		if (taxCost > 0) {
			line_items.push({
				price_data: {
					currency: "aed",
					product_data: {
						name: taxName,
						description: "Taxes & VAT",
					},
					unit_amount: Math.round(taxCost * 100),
				},
				quantity: 1,
			});
		}

		let stripeDiscounts = undefined;

		if (appliedCouponDoc) {
			try {
				let couponParams: any = { duration: "once" };
				if (appliedCouponDoc.discountType === "percentage") {
					couponParams.percent_off = appliedCouponDoc.discountAmount;
				} else {
					couponParams.amount_off = Math.round(
						appliedCouponDoc.discountAmount * 100
					);
					couponParams.currency = "aed";
				}
				const stripeCoupon = await stripe.coupons.create(couponParams);
				stripeDiscounts = [{ coupon: stripeCoupon.id }];

				// We can increment usage here for Stripe, but realistically a webhook on successful payment is better.
				// For now, we will increment it on checkout initiation to prevent over-usage if they open multiple windows.
				appliedCouponDoc.usedCount += 1;
				await appliedCouponDoc.save();
			} catch (e) {
				console.error("Failed to create Stripe coupon:", e);
			}
		}

		// Pre-create Order for Stripe payment
		const stripeTotal = cartTotal + shippingCost + taxCost;
		const isObjectIdUser = userId && mongoose.Types.ObjectId.isValid(userId);

		const newOrder = new Order({
			userId: isObjectIdUser ? userId : undefined,
			email: contact?.email || authEmail || "guest@example.com",
			status: "PENDING",
			items,
			total: stripeTotal,
			shippingCost,
			taxAmount: taxCost,
			couponCode: appliedCouponDoc?.code,
			discountAmount: baseCartTotal - cartTotal,
			paymentMethod: "Stripe",
			shippingMethod: shippingMethod === "express" ? "express" : "standard",
			isPaid: false,
			shippingAddress: {
				firstName: shippingAddress?.firstName || "Unknown",
				lastName: shippingAddress?.lastName || "Unknown",
				addressLine1: shippingAddress?.addressLine1 || "Unknown",
				addressLine2: shippingAddress?.addressLine2 || "",
				city: shippingAddress?.city || "Unknown",
				state: shippingAddress?.state || "Unknown",
				postalCode: shippingAddress?.postalCode || "",
				country: shippingAddress?.country || "UAE",
				phone: contact?.phone || "",
			},
		});

		await newOrder.save();

		const stripeSession = await stripe.checkout.sessions.create({
			payment_method_types: ["card"],
			line_items,
			discounts: stripeDiscounts,
			mode: "payment",
			success_url: `${origin}/thank-you?session_id={CHECKOUT_SESSION_ID}&orderId=${newOrder._id.toString()}`,
			cancel_url: `${origin}/cart`,
			customer_email: contact?.email || authEmail || undefined,
			metadata: {
				orderId: newOrder._id.toString(),
				cartId: cart._id ? cart._id.toString() : "",
				userId: userId || "",
				// Pass shipping details so webhook can use it
				s_first: shippingAddress?.firstName || "",
				s_last: shippingAddress?.lastName || "",
				s_line1: shippingAddress?.addressLine1 || "",
				s_line2: shippingAddress?.addressLine2 || "",
				s_city: shippingAddress?.city || "",
				s_state: shippingAddress?.state || "",
				s_postal: shippingAddress?.postalCode || "",
				s_country: shippingAddress?.country || "UAE",
				s_phone: contact?.phone || "",
				s_cost: shippingCost.toString(),
				s_tax: taxCost.toString(),
				s_coupon: appliedCouponDoc?.code || "",
				s_discount: (baseCartTotal - cartTotal).toString(),
				s_method: shippingMethod === "express" ? "express" : "standard",
			},
			payment_intent_data: {
				metadata: {
					orderId: newOrder._id.toString(),
				},
			},
			// Disable Stripe's built-in address collection since we collected it
			billing_address_collection: "auto",
		});

		newOrder.stripeTransactionId = stripeSession.id;
		await newOrder.save();

		return NextResponse.json({ url: stripeSession.url, orderId: newOrder._id.toString() });
	} catch (error) {
		console.error("Stripe checkout error:", error);
		const errorMessage =
			error instanceof Error ? error.message : "Internal Server Error";
		return NextResponse.json({ error: errorMessage }, { status: 500 });
	}
}
