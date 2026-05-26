import type { RequestHandler } from './$types';

const GATEWAY_INTERNAL = 'http://127.0.0.1:8642';
const API_KEY = 'hermes-zephyr-2026';

export const GET: RequestHandler = async ({ params, request }) => {
	const path = params.path ? `/${params.path}` : '/';
	return proxy(request, path, 'GET');
};

export const POST: RequestHandler = async ({ params, request }) => {
	const path = params.path ? `/${params.path}` : '/';
	return proxy(request, path, 'POST');
};

export const PUT: RequestHandler = async ({ params, request }) => {
	const path = params.path ? `/${params.path}` : '/';
	return proxy(request, path, 'PUT');
};

export const PATCH: RequestHandler = async ({ params, request }) => {
	const path = params.path ? `/${params.path}` : '/';
	return proxy(request, path, 'PATCH');
};

export const DELETE: RequestHandler = async ({ params, request }) => {
	const path = params.path ? `/${params.path}` : '/';
	return proxy(request, path, 'DELETE');
};

export const OPTIONS: RequestHandler = async () => {
	return new Response(null, {
		status: 204,
		headers: {
			'Access-Control-Allow-Origin': '*',
			'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
			'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Hermes-Session-Id'
		}
	});
};

const CORS_ORIGIN = '*';

function corsHeaders(): Headers {
	return new Headers({
		'Access-Control-Allow-Origin': CORS_ORIGIN,
		'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
		'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Hermes-Session-Id',
		'Access-Control-Allow-Credentials': 'true'
	});
}

async function proxy(original: Request, path: string, method: string): Promise<Response> {
	const url = `${GATEWAY_INTERNAL}${path}`;

	const headers = new Headers();
	headers.set('Authorization', `Bearer ${API_KEY}`);

	// Forward content-type from original request
	const ct = original.headers.get('Content-Type');
	if (ct) headers.set('Content-Type', ct);

	// Forward session ID header if present
	const sessionId = original.headers.get('X-Hermes-Session-Id');
	if (sessionId) headers.set('X-Hermes-Session-Id', sessionId);

	const init: RequestInit = { method, headers };

	if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
		init.body = await original.text();
	}

	const res = await fetch(url, init);

	// Check if this is an SSE/streaming response
	const isStream = res.headers.get('Content-Type')?.includes('text/event-stream');

	const responseHeaders = new Headers();
	responseHeaders.set('Content-Type', res.headers.get('Content-Type') || 'application/json');

	// Always add CORS
	for (const [k, v] of corsHeaders().entries()) {
		responseHeaders.set(k, v);
	}

	if (isStream) {
		// SSE: pipe the stream through directly, don't buffer
		responseHeaders.set('Cache-Control', 'no-cache');
		responseHeaders.set('Connection', 'keep-alive');
		responseHeaders.set('X-Accel-Buffering', 'no'); // nginx passthrough

		return new Response(res.body, {
			status: res.status,
			headers: responseHeaders
		});
	}

	// Non-stream: buffer and return
	const body = await res.text();
	return new Response(body, {
		status: res.status,
		headers: responseHeaders
	});
}
