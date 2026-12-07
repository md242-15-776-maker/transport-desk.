/**
 * API client. Both sites use it with their own session store.
 *
 *   const api = createApi({ app: "student", hadSession: () => session.isSignedIn(), onUnauthorized: () => ... });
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

export function createApi({ base = "/api/v1", app = "student", hadSession = () => false, onUnauthorized = () => {} } = {}) {
  return async function api(path, { method = "GET", body } = {}) {
    // The session lives in an httpOnly cookie the browser sends by itself; JavaScript never sees it (S1).
    const headers = { "X-TD-Request": "1", "X-TD-App": app };
    const isFile = typeof Blob !== "undefined" && body instanceof Blob; // a picture is sent as the raw body
    if (isFile) headers["Content-Type"] = body.type;
    else if (body !== undefined) headers["Content-Type"] = "application/json";

    let res;
    try {
      res = await fetch(base + path, { method, headers, credentials: "same-origin", body: isFile ? body : body !== undefined ? JSON.stringify(body) : undefined });
    } catch {
      throw new ApiError("Network problem. Check your connection and try again.", 0, null);
    }

    let data = null;
    try {
      data = await res.json();
    } catch {
      /* empty or non-JSON body */
    }

    if (res.status === 401 && hadSession() && path !== "/auth/login") onUnauthorized();
    if (!res.ok) throw new ApiError((data && data.error) || "Request failed.", res.status, data);
    return data;
  };
}
