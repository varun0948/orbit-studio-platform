export class ApiError extends Error {
    constructor(message, {status, code, fieldErrors, retryAfter, payload} = {}) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.code = code;
        this.fieldErrors = fieldErrors ?? {};
        this.retryAfter = retryAfter;
        this.payload = payload;
    }
}

async function readPayload(response) {
    const contentType = response.headers.get('content-type') ?? '';

    if (response.status === 204) return null;

    if (contentType.includes('application/json')) {
        try {
            return await response.json();
        } catch {
            return null;
        }
    }

    const text = await response.text();
    return text ? {message: text} : null;
}

export async function apiRequest(path, options = {}) {
    const {
        body,
        headers: suppliedHeaders,
        method = 'GET',
        ...requestOptions
    } = options;
    const headers = new Headers(suppliedHeaders);
    let requestBody = body;

    if (body !== undefined && body !== null && !(body instanceof FormData)) {
        if (!headers.has('Content-Type')) {
            headers.set('Content-Type', 'application/json');
        }

        if (headers.get('Content-Type')?.includes('application/json') && typeof body !== 'string') {
            requestBody = JSON.stringify(body);
        }
    }

    const response = await fetch(path, {
        ...requestOptions,
        method,
        headers,
        body: requestBody,
        credentials: 'include',
        cache: method === 'GET' ? 'no-store' : requestOptions.cache,
    });
    const payload = await readPayload(response);

    if (!response.ok) {
        const problem = payload?.error;
        const message = problem?.message ?? payload?.message ?? `Request failed (${response.status}).`;

        throw new ApiError(message, {
            status: response.status,
            code: problem?.code,
            fieldErrors: problem?.fieldErrors,
            retryAfter: response.headers.get('Retry-After'),
            payload,
        });
    }

    return payload;
}

export function errorMessage(error, fallback) {
    return error instanceof ApiError && error.message ? error.message : fallback;
}
