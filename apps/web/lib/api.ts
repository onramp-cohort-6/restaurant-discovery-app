const API_URL = process.env.NEXT_PUBLIC_API_URL;

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// What to tell the user when a form or button fails
export function errorMessage(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : 'Something went wrong. Please try again.';
}

// A request that never got an answer (API down or restarting, no network):
// status 0, so pages can tell it apart from an HTTP error and offer a retry
export const NETWORK_ERROR_STATUS = 0;

export async function fetcher<T>(endpoint: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${endpoint}`, { credentials: 'include' });
  } catch {
    throw new ApiError(
      NETWORK_ERROR_STATUS,
      'Couldn’t reach the server. Check your connection and try again.',
    );
  }

  if (!res.ok) {
    const error = await res
      .json()
      .catch(() => ({ message: 'An error occurred' }));
    throw new ApiError(res.status, error.message || 'An error occurred');
  }

  return res.json();
}

export async function apiPost<T>(endpoint: string, data?: unknown): Promise<T> {
  const res = await fetch(`${API_URL}${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: data ? JSON.stringify(data) : undefined,
  });

  if (!res.ok) {
    const error = await res
      .json()
      .catch(() => ({ message: 'An error occurred' }));
    throw new ApiError(res.status, error.message || 'An error occurred');
  }

  return res.json();
}

export async function apiPatch<T>(
  endpoint: string,
  data?: unknown,
): Promise<T> {
  const res = await fetch(`${API_URL}${endpoint}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: data ? JSON.stringify(data) : undefined,
  });

  if (!res.ok) {
    const error = await res
      .json()
      .catch(() => ({ message: 'An error occurred' }));
    throw new ApiError(res.status, error.message || 'An error occurred');
  }

  return res.json();
}

export async function apiPut<T>(endpoint: string, data: unknown): Promise<T> {
  const res = await fetch(`${API_URL}${endpoint}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(data),
  });

  if (!res.ok) {
    const error = await res
      .json()
      .catch(() => ({ message: 'An error occurred' }));
    throw new ApiError(res.status, error.message || 'An error occurred');
  }

  return res.json();
}

// Pass a type when the endpoint answers with a body; a 204 answers nothing
export async function apiDelete<T = void>(endpoint: string): Promise<T> {
  const res = await fetch(`${API_URL}${endpoint}`, {
    method: 'DELETE',
    credentials: 'include',
  });

  if (!res.ok) {
    const error = await res
      .json()
      .catch(() => ({ message: 'An error occurred' }));
    throw new ApiError(res.status, error.message || 'An error occurred');
  }

  return res.status === 204 ? (undefined as T) : res.json();
}

// POST multipart/form-data, e.g. a file upload. No Content-Type header: the
// browser sets it, including the boundary that separates the parts.
export async function apiPostForm<T>(
  endpoint: string,
  data: FormData,
): Promise<T> {
  const res = await fetch(`${API_URL}${endpoint}`, {
    method: 'POST',
    credentials: 'include',
    body: data,
  });

  if (!res.ok) {
    const error = await res
      .json()
      .catch(() => ({ message: 'An error occurred' }));
    throw new ApiError(res.status, error.message || 'An error occurred');
  }

  return res.json();
}

export { API_URL };
