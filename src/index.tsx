import * as React from 'react';

const DEFAULT_BASE = 'https://pay.u.cash';

export interface HostedCheckoutOptions {
	cloud: string;
	amount: string | number;
	currency?: string;
	title?: string;
	externalReference?: string;
	redirectUrl?: string;
	baseUrl?: string;
}

/** Build a hosted U.CASH Pay checkout URL (publishable cloud token, no server needed). */
export function hostedCheckoutUrl(opts: HostedCheckoutOptions): string {
	const base = (opts.baseUrl || DEFAULT_BASE).replace(/\/+$/, '');
	const params = new URLSearchParams({ cloud: opts.cloud, amount: String(opts.amount) });
	if (opts.currency) params.set('currency', opts.currency);
	if (opts.title) params.set('title', opts.title);
	if (opts.externalReference) params.set('external_reference', opts.externalReference);
	if (opts.redirectUrl) params.set('redirect', opts.redirectUrl);
	return `${base}/embed.php?${params.toString()}`;
}

export interface UcashPayButtonProps extends HostedCheckoutOptions {
	buttonText?: string;
	className?: string;
	style?: React.CSSProperties;
	children?: React.ReactNode;
}

/** A "Pay with U.CASH" button/link that opens the hosted checkout. Pure client-side. */
export const UcashPayButton: React.FC<UcashPayButtonProps> = ({
	cloud,
	amount,
	currency = 'USD',
	title,
	externalReference,
	redirectUrl,
	baseUrl,
	buttonText = 'Pay with U.CASH',
	className,
	style,
	children,
}) => {
	const href = hostedCheckoutUrl({ cloud, amount, currency, title, externalReference, redirectUrl, baseUrl });
	return (
		<a href={href} target="_blank" rel="noopener noreferrer" className={className} style={style}>
			{children ?? buttonText}
		</a>
	);
};

export default UcashPayButton;

export interface CreateCheckoutResult {
	ok: boolean;
	payment_url: string;
	transaction_id: number | null;
	message?: string;
}

/**
 * Server-side helper: create a transaction-tracked checkout and return the payment URL + id.
 * Call this from a server route (Next.js API route / route handler, Node server). Idempotent per externalReference.
 */
export async function createUcashCheckout(params: HostedCheckoutOptions): Promise<CreateCheckoutResult> {
	const base = (params.baseUrl || DEFAULT_BASE).replace(/\/+$/, '');
	const body = new URLSearchParams({
		function: 'create-transaction',
		amount: String(params.amount),
		currency_code: params.currency || 'USD',
		cryptocurrency_code: '',
		external_reference: params.externalReference || '',
		title: params.title || '',
		redirect: params.redirectUrl || '',
		cloud: params.cloud,
		idempotent: '1',
	});
	const res = await fetch(`${base}/payment/ajax.php`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
		body,
	});
	const json: { success?: boolean; response?: unknown; message?: string } = await res.json();
	let payment_url = '';
	let transaction_id: number | null = null;
	if (Array.isArray(json.response)) {
		for (const v of json.response) {
			if (!payment_url && typeof v === 'string' && /^https?:\/\//i.test(v)) payment_url = v;
			if (transaction_id === null && (typeof v === 'number' || /^\d+$/.test(String(v)))) {
				const n = Number(v);
				if (n > 0) transaction_id = n;
			}
		}
	}
	return { ok: !!json.success, payment_url, transaction_id, message: json.message };
}
