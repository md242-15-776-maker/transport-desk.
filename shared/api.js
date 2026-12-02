/**
 * API client. Both sites use it with their own session store.
 *
 *   const api = createApi({ getToken: () => session.get().token, onUnauthorized: () => ... });
 *   const rules = await api("/rules");
 *   await api("/notices", { method: "POST", body: { title, content } });
 *
 * Errors are thrown as ApiError with a user-safe message and the HTTP status.
 */

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data; // full JSON body (e.g. { passwordRequired: true })
  }
}

export function createApi({ base = "/api/v1", getToken = () => null, onUnauthorized = () => {} } = {}) {
  return async function api(path, { method = "GET", body } = {}) {
    const token = getToken();
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = "Bearer " + token;

    let res;
    try {
      res = await fetch(base + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    } catch {
      throw new ApiError("Network problem. Check your connection and try again.", 0, null);
    }

    let data = null;
    try {
      data = await res.json();
    } catch {
      /* empty or non-JSON body */
    }

    if (res.status === 401 && token && path !== "/auth/login") onUnauthorized();
    if (!res.ok) throw new ApiError((data && data.error) || "Request failed.", res.status, data);
    return data;
  };
}
