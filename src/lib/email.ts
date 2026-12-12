import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

function escapeHtml(str: string): string {
	return String(str || "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#039;");
}

interface OrderEmailOptions {
	heading: string;
	badgeText: string;
	badgeBg: string;
	badgeColor: string;
	introText: string;
	order: any;
	actionButton?: { text: string; url: string };
	noticeBox?: { title: string; content: string; bg: string; color: string; border: string };
}

function buildOrderEmailHtml({
	heading,
	badgeText,
	badgeBg,
	badgeColor,
	introText,
	order,
	actionButton,
	noticeBox,
}: OrderEmailOptions): string {
	const orderIdStr = order._id
		? order._id.toString()
		: order.id?.toString() || "UNKNOWN";
	const baseUrl = process.env.NEXTAUTH_URL || "https://rewayabooks.com";

	const itemsHtml = (order.items || [])
		.map(
			(item: any) => `
		<tr>
			<td style="padding: 12px 0; border-bottom: 1px solid #f1f5f9; font-size: 14px; color: #1e293b;">
				<div style="font-weight: 600;">${escapeHtml(item.title || "Book")}</div>
				<div style="color: #64748b; font-size: 12px; margin-top: 2px;">Quantity: ${item.quantity}</div>
			</td>
			<td style="padding: 12px 0; border-bottom: 1px solid #f1f5f9; text-align: right; font-size: 14px; font-weight: 600; color: #1e293b; white-space: nowrap;">
				${Number(item.price || 0).toFixed(2)} AED
			</td>
		</tr>`
		)
		.join("");

	const address = order.shippingAddress;
	const addressHtml = address
		? `
		<div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; margin-top: 16px; font-size: 13px; color: #475569; line-height: 1.5;">
			<div style="font-weight: 700; color: #0f172a; margin-bottom: 4px;">Shipping Address</div>
			${escapeHtml(address.firstName || "")} ${escapeHtml(address.lastName || "")}<br/>
			${escapeHtml(address.addressLine1 || "")}${address.addressLine2 ? `<br/>${escapeHtml(address.addressLine2)}` : ""}<br/>
			${escapeHtml(address.city || "")}${address.state ? `, ${escapeHtml(address.state)}` : ""}${address.postalCode ? ` ${escapeHtml(address.postalCode)}` : ""}<br/>
			${escapeHtml(address.country || "UAE")}<br/>
			${address.phone ? `Phone: ${escapeHtml(address.phone)}` : ""}
		</div>`
		: "";

	const noticeHtml = noticeBox
		? `
		<div style="background: ${noticeBox.bg}; border: 1px solid ${noticeBox.border}; color: ${noticeBox.color}; border-radius: 8px; padding: 14px; margin: 18px 0; font-size: 13px; line-height: 1.5;">
			<strong style="display: block; font-size: 14px; margin-bottom: 2px;">${escapeHtml(noticeBox.title)}</strong>
			${noticeBox.content}
		</div>`
		: "";

	const buttonHtml = actionButton
		? `
		<div style="text-align: center; margin: 28px 0 10px;">
			<a href="${actionButton.url}" style="background-color: #0f172a; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 6px; font-weight: 600; font-size: 14px; display: inline-block;">
				${escapeHtml(actionButton.text)}
			</a>
		</div>`
		: "";

	return `
		<!DOCTYPE html>
		<html>
		<head>
			<meta charset="utf-8">
			<meta name="viewport" content="width=device-width, initial-scale=1.0">
			<title>${escapeHtml(heading)}</title>
		</head>
		<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px 12px; color: #1e293b;">
			<div style="max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
				<!-- Header with Logo -->
				<div style="padding: 24px; text-align: center; border-bottom: 1px solid #f1f5f9; background: #ffffff;">
					<a href="${baseUrl}" target="_blank">
						<img src="https://rewayabooks.com/logo-website.png" alt="Rewaya Books" style="max-width: 140px; height: auto;" />
					</a>
				</div>

				<!-- Main Content -->
				<div style="padding: 28px 24px;">
					<!-- Status Badge -->
					<div style="margin-bottom: 12px;">
						<span style="background-color: ${badgeBg}; color: ${badgeColor}; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; padding: 4px 10px; border-radius: 9999px;">
							${escapeHtml(badgeText)}
						</span>
					</div>

					<h1 style="font-size: 22px; font-weight: 700; color: #0f172a; margin: 0 0 8px 0;">
						${escapeHtml(heading)}
					</h1>
					<p style="font-size: 14px; color: #475569; line-height: 1.6; margin: 0 0 18px 0;">
						${introText}
					</p>

					${noticeHtml}

					<!-- Order Info Bar -->
					<div style="background: #f8fafc; border-radius: 8px; padding: 12px 16px; margin: 20px 0; font-size: 13px; display: flex; justify-content: space-between;">
						<div>
							<span style="color: #64748b;">Order Ref:</span>
							<strong style="color: #0f172a; font-family: monospace;"> #${orderIdStr.slice(-8).toUpperCase()}</strong>
						</div>
						<div>
							<span style="color: #64748b;">Payment:</span>
							<strong style="color: #0f172a;"> ${order.paymentMethod || "Stripe"}</strong>
						</div>
					</div>

					<!-- Items Table -->
					<table style="width: 100%; border-collapse: collapse; margin-top: 10px;">
						<thead>
							<tr>
								<th style="text-align: left; font-size: 11px; text-transform: uppercase; color: #94a3b8; padding-bottom: 8px; border-bottom: 2px solid #f1f5f9;">Item</th>
								<th style="text-align: right; font-size: 11px; text-transform: uppercase; color: #94a3b8; padding-bottom: 8px; border-bottom: 2px solid #f1f5f9;">Price</th>
							</tr>
						</thead>
						<tbody>
							${itemsHtml}
						</tbody>
					</table>

					<!-- Summary Breakdown -->
					<div style="margin-top: 16px; border-top: 1px solid #e2e8f0; padding-top: 14px;">
						<div style="display: flex; justify-content: space-between; font-size: 13px; color: #64748b; margin-bottom: 6px;">
							<span>Shipping (${order.shippingMethod || "Standard"})</span>
							<span style="font-weight: 600; color: #1e293b;">${Number(order.shippingCost || 0).toFixed(2)} AED</span>
						</div>
						${
							order.taxAmount > 0
								? `<div style="display: flex; justify-content: space-between; font-size: 13px; color: #64748b; margin-bottom: 6px;">
							<span>Tax & VAT</span>
							<span style="font-weight: 600; color: #1e293b;">${Number(order.taxAmount).toFixed(2)} AED</span>
						</div>`
								: ""
						}
						${
							order.discountAmount > 0
								? `<div style="display: flex; justify-content: space-between; font-size: 13px; color: #16a34a; margin-bottom: 6px;">
							<span>Discount ${order.couponCode ? `(${escapeHtml(order.couponCode)})` : ""}</span>
							<span style="font-weight: 600;">-${Number(order.discountAmount).toFixed(2)} AED</span>
						</div>`
								: ""
						}
						<div style="display: flex; justify-content: space-between; font-size: 16px; font-weight: 700; color: #0f172a; margin-top: 10px; padding-top: 10px; border-top: 2px solid #0f172a;">
							<span>Total</span>
							<span>${Number(order.total || 0).toFixed(2)} AED</span>
						</div>
					</div>

					${addressHtml}

					${buttonHtml}
				</div>

				<!-- Footer -->
				<div style="background: #f8fafc; border-top: 1px solid #f1f5f9; padding: 20px 24px; text-align: center; font-size: 12px; color: #94a3b8;">
					<p style="margin: 0 0 6px 0;">Need assistance? Reply to this email or reach us at <a href="mailto:support@rewayabooks.com" style="color: #64748b; text-decoration: underline;">support@rewayabooks.com</a></p>
					<p style="margin: 0;">&copy; ${new Date().getFullYear()} Rewaya Books. All rights reserved. United Arab Emirates.</p>
				</div>
			</div>
		</body>
		</html>
	`;
}

export async function sendOrderConfirmationEmail(order: any, customerEmail: string) {
	if (!process.env.RESEND_API_KEY) {
		console.warn("RESEND_API_KEY is not set. Skipping order confirmation email.");
		return null;
	}

	const fromEmail = process.env.RESEND_FROM_EMAIL || "updates@rewayabooks.com";
	const orderIdStr = order._id ? order._id.toString() : order.id || "";
	const baseUrl = process.env.NEXTAUTH_URL || "https://rewayabooks.com";

	try {
		const html = buildOrderEmailHtml({
			heading: "Thank you for your order!",
			badgeText: "Order Confirmed",
			badgeBg: "#ecfdf5",
			badgeColor: "#059669",
			introText:
				"We have received your order and are currently preparing your books. We will notify you as soon as your package ships.",
			order,
			actionButton: {
				text: "View Your Order",
				url: `${baseUrl}/thank-you?orderId=${orderIdStr}`,
			},
		});

		const { data, error } = await resend.emails.send({
			from: `Rewaya Orders <${fromEmail}>`,
			to: customerEmail,
			subject: `Order Confirmation #${orderIdStr.slice(-8).toUpperCase()} - Rewaya Books`,
			html,
		});

		if (error) {
			console.error("[Email] Error sending order confirmation email:", error);
			return null;
		}

		console.log(`[Email] Order confirmation sent for order ${orderIdStr}`);
		return data;
	} catch (error) {
		console.error("[Email] Exception sending order confirmation email:", error);
		return null;
	}
}

export async function sendOrderCancelledEmail(
	order: any,
	customerEmail: string,
	reason?: string
) {
	if (!process.env.RESEND_API_KEY) {
		console.warn("RESEND_API_KEY is not set. Skipping order cancellation email.");
		return null;
	}

	const fromEmail = process.env.RESEND_FROM_EMAIL || "updates@rewayabooks.com";
	const orderIdStr = order._id ? order._id.toString() : order.id || "";
	const baseUrl = process.env.NEXTAUTH_URL || "https://rewayabooks.com";

	try {
		const isPaid = order.isPaid || order.paymentMethod === "Stripe";
		const refundText = isPaid
			? "If you were charged for this order, your refund has been processed. Depending on your bank, it should reflect on your account statement within 5–10 business days."
			: "Since this was Cash on Delivery, no payment was collected.";

		const html = buildOrderEmailHtml({
			heading: "Your order has been cancelled",
			badgeText: "Order Cancelled",
			badgeBg: "#fef2f2",
			badgeColor: "#dc2626",
			introText: `Your order #${orderIdStr.slice(-8).toUpperCase()} has been cancelled.`,
			order,
			noticeBox: {
				title: "Cancellation Notice",
				content: `${escapeHtml(reason ? `Reason: ${reason}. ` : "")}${refundText}`,
				bg: "#fff1f2",
				color: "#9f1239",
				border: "#fecdd3",
			},
			actionButton: {
				text: "Explore Our Bookstore",
				url: `${baseUrl}/shop`,
			},
		});

		const { data, error } = await resend.emails.send({
			from: `Rewaya Orders <${fromEmail}>`,
			to: customerEmail,
			subject: `Order Cancelled #${orderIdStr.slice(-8).toUpperCase()} - Rewaya Books`,
			html,
		});

		if (error) {
			console.error("[Email] Error sending cancellation email:", error);
			return null;
		}

		console.log(`[Email] Order cancellation email sent for order ${orderIdStr}`);
		return data;
	} catch (error) {
		console.error("[Email] Exception sending cancellation email:", error);
		return null;
	}
}

export async function sendOrderShippedEmail(
	order: any,
	customerEmail: string,
	trackingNumber?: string
) {
	if (!process.env.RESEND_API_KEY) {
		console.warn("RESEND_API_KEY is not set. Skipping shipping email.");
		return null;
	}

	const fromEmail = process.env.RESEND_FROM_EMAIL || "updates@rewayabooks.com";
	const orderIdStr = order._id ? order._id.toString() : order.id || "";
	const baseUrl = process.env.NEXTAUTH_URL || "https://rewayabooks.com";

	try {
		const trackingContent = trackingNumber
			? `Tracking Number: <strong>${escapeHtml(trackingNumber)}</strong>. You can use this number to track your package.`
			: "Our courier is en route to deliver your package to your shipping address.";

		const html = buildOrderEmailHtml({
			heading: "Your books are on the way! 📦",
			badgeText: "Shipped",
			badgeBg: "#eff6ff",
			badgeColor: "#2563eb",
			introText: `Great news! Order #${orderIdStr.slice(-8).toUpperCase()} has shipped and is on its way to you.`,
			order,
			noticeBox: {
				title: "Shipment Update",
				content: trackingContent,
				bg: "#f0fdf4",
				color: "#166534",
				border: "#bbf7d0",
			},
			actionButton: {
				text: "View Order Details",
				url: `${baseUrl}/profile/orders`,
			},
		});

		const { data, error } = await resend.emails.send({
			from: `Rewaya Delivery <${fromEmail}>`,
			to: customerEmail,
			subject: `Your Order #${orderIdStr.slice(-8).toUpperCase()} Has Shipped! 📦 - Rewaya Books`,
			html,
		});

		if (error) {
			console.error("[Email] Error sending shipped email:", error);
			return null;
		}

		console.log(`[Email] Shipped notification sent for order ${orderIdStr}`);
		return data;
	} catch (error) {
		console.error("[Email] Exception sending shipped email:", error);
		return null;
	}
}

export async function sendOrderDeliveredEmail(order: any, customerEmail: string) {
	if (!process.env.RESEND_API_KEY) {
		console.warn("RESEND_API_KEY is not set. Skipping delivered email.");
		return null;
	}

	const fromEmail = process.env.RESEND_FROM_EMAIL || "updates@rewayabooks.com";
	const orderIdStr = order._id ? order._id.toString() : order.id || "";
	const baseUrl = process.env.NEXTAUTH_URL || "https://rewayabooks.com";

	try {
		const html = buildOrderEmailHtml({
			heading: "Your package has been delivered! 🎉",
			badgeText: "Delivered",
			badgeBg: "#ecfdf5",
			badgeColor: "#059669",
			introText: `Your order #${orderIdStr.slice(-8).toUpperCase()} has been delivered to your address. We hope you enjoy reading your new books!`,
			order,
			actionButton: {
				text: "Shop More Books",
				url: `${baseUrl}/shop`,
			},
		});

		const { data, error } = await resend.emails.send({
			from: `Rewaya Delivery <${fromEmail}>`,
			to: customerEmail,
			subject: `Delivered: Order #${orderIdStr.slice(-8).toUpperCase()} - Rewaya Books`,
			html,
		});

		if (error) {
			console.error("[Email] Error sending delivered email:", error);
			return null;
		}

		console.log(`[Email] Delivered notification sent for order ${orderIdStr}`);
		return data;
	} catch (error) {
		console.error("[Email] Exception sending delivered email:", error);
		return null;
	}
}

export async function sendOrderPaymentFailedEmail(
	order: any,
	customerEmail: string,
	errorMessage?: string
) {
	if (!process.env.RESEND_API_KEY) {
		console.warn("RESEND_API_KEY is not set. Skipping payment failed email.");
		return null;
	}

	const fromEmail = process.env.RESEND_FROM_EMAIL || "updates@rewayabooks.com";
	const orderIdStr = order._id ? order._id.toString() : order.id || "";
	const baseUrl = process.env.NEXTAUTH_URL || "https://rewayabooks.com";

	try {
		const html = buildOrderEmailHtml({
			heading: "Payment Failed for your order",
			badgeText: "Payment Failed",
			badgeBg: "#fffbeb",
			badgeColor: "#b45309",
			introText: `We were unable to process your payment for Order #${orderIdStr.slice(-8).toUpperCase()}.`,
			order,
			noticeBox: {
				title: "Payment Issue",
				content: `${escapeHtml(errorMessage || "Your card was declined or the payment session expired.")} Don't worry, your items have not been lost. You can retry your payment by clicking the button below.`,
				bg: "#fffbeb",
				color: "#92400e",
				border: "#fde68a",
			},
			actionButton: {
				text: "Retry Checkout",
				url: `${baseUrl}/checkout`,
			},
		});

		const { data, error } = await resend.emails.send({
			from: `Rewaya Orders <${fromEmail}>`,
			to: customerEmail,
			subject: `Action Required: Payment Failed for Order #${orderIdStr.slice(-8).toUpperCase()} - Rewaya Books`,
			html,
		});

		if (error) {
			console.error("[Email] Error sending payment failed email:", error);
			return null;
		}

		console.log(`[Email] Payment failed notification sent for order ${orderIdStr}`);
		return data;
	} catch (error) {
		console.error("[Email] Exception sending payment failed email:", error);
		return null;
	}
}

export async function sendWelcomeEmail(customerEmail: string) {
	if (!process.env.RESEND_API_KEY) {
		console.warn("RESEND_API_KEY is not set. Skipping welcome email.");
		return null;
	}

	const fromEmail = process.env.RESEND_FROM_EMAIL || "updates@rewayabooks.com";
	const baseUrl = process.env.NEXTAUTH_URL || "https://rewayabooks.com";
	const unsubscribeUrl = `${baseUrl}/api/unsubscribe?email=${encodeURIComponent(customerEmail)}`;

	try {
		const html = `
			<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 580px; margin: 0 auto; color: #1e293b; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden;">
				<div style="padding: 24px; text-align: center; border-bottom: 1px solid #f1f5f9;">
					<a href="${baseUrl}">
						<img src="https://rewayabooks.com/logo-website.png" alt="Rewaya Books" style="max-width: 140px; height: auto;" />
					</a>
				</div>
				<div style="padding: 32px 24px; text-align: center;">
					<h1 style="color: #0f172a; font-size: 22px; font-weight: 700; margin: 0 0 12px 0;">Welcome to Rewaya Books! 📚</h1>
					<p style="font-size: 15px; line-height: 1.6; color: #475569; margin: 0 0 20px 0;">
						Thank you for joining our community! You will be the first to know about our latest book releases, curated sets, and exclusive member discounts.
					</p>
					<a href="${baseUrl}/shop" style="background-color: #0f172a; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 6px; font-weight: 600; font-size: 14px; display: inline-block;">
						Start Browsing Books
					</a>
				</div>
				<div style="background: #f8fafc; border-top: 1px solid #f1f5f9; padding: 18px 24px; text-align: center; font-size: 12px; color: #94a3b8;">
					<p style="margin: 0 0 6px 0;">Happy Reading from The Rewaya Team</p>
					<p style="margin: 0;">If you no longer wish to receive these emails, you can <a href="${unsubscribeUrl}" style="color: #64748b; text-decoration: underline;">unsubscribe here</a>.</p>
				</div>
			</div>
		`;

		const { data, error } = await resend.emails.send({
			from: `Rewaya Updates <${fromEmail}>`,
			to: customerEmail,
			subject: "Welcome to Rewaya Books! 🎉",
			html,
		});

		if (error) {
			console.error("[Email] Error sending welcome email:", error);
			return null;
		}

		console.log(`[Email] Welcome email sent to ${customerEmail}`);
		return data;
	} catch (error) {
		console.error("[Email] Exception sending welcome email:", error);
		return null;
	}
}

export async function sendContactEmail(name: string, email: string, message: string) {
	if (!process.env.RESEND_API_KEY) {
		console.warn("RESEND_API_KEY is not set. Skipping contact email.");
		return null;
	}

	const fromEmail = process.env.RESEND_FROM_EMAIL || "updates@rewayabooks.com";
	const supportEmail = "support@rewayabooks.com";

	try {
		const html = `
			<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 580px; margin: 0 auto; color: #1e293b; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; padding: 28px;">
				<h2 style="color: #0f172a; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px; margin-top: 0;">New Contact Form Message</h2>
				<p><strong>Name:</strong> ${escapeHtml(name)}</p>
				<p><strong>Email:</strong> <a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></p>
				<div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin-top: 16px;">
					<p style="white-space: pre-wrap; margin: 0; color: #334155; font-size: 14px; line-height: 1.5;">${escapeHtml(message)}</p>
				</div>
			</div>
		`;

		const { data, error } = await resend.emails.send({
			from: `Rewaya Contact <${fromEmail}>`,
			to: supportEmail,
			replyTo: email,
			subject: `Contact Inquiry from ${name} - Rewaya Books`,
			html,
		});

		if (error) {
			console.error("[Email] Error sending contact email:", error);
			return null;
		}

		console.log(`[Email] Contact email sent from ${email}`);
		return data;
	} catch (error) {
		console.error("[Email] Exception sending contact email:", error);
		return null;
	}
}
