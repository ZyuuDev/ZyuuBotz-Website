// API client for ZyuuBotz Control Plane Backend

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");
const TOKEN_KEY = "zyuu_customer_token";
const USER_KEY = "zyuu_customer_user";

export const getStoredToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
};

export const setStoredToken = (token) => {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {}
};

export const getStoredUser = () => {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const setStoredUser = (user) => {
  try {
    if (user) {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(USER_KEY);
    }
  } catch {}
};

export const clearAuth = () => {
  setStoredToken("");
  setStoredUser(null);
};

export const isAuthenticated = () => Boolean(getStoredToken());

/**
 * Common fetch wrapper attaching Bearer token without leaking credentials into URLs.
 */
async function apiFetch(path, options = {}) {
  const url = `${API_BASE_URL}${path.startsWith("/") ? "" : "/"}${path}`;
  const token = getStoredToken();

  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (token && !headers["Authorization"] && !headers["authorization"]) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  // Handle unauthorized automatically
  if (response.status === 401 && !path.includes("/login") && !path.includes("/register")) {
    clearAuth();
    window.dispatchEvent(new CustomEvent("zyuu:unauthorized"));
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.error || `Request failed with status ${response.status}`);
    error.status = response.status;
    error.code = data.code;
    error.data = data;
    throw error;
  }

  return data;
}

// ==========================================
// Authentication
// ==========================================

export async function registerCustomer({ username, email, password, displayName, botName }) {
  const data = await apiFetch("/api/customer/register", {
    method: "POST",
    body: JSON.stringify({ username, email, password, displayName, botName }),
  });

  if (data.token) {
    setStoredToken(data.token);
    setStoredUser(data.user);
  }
  return data;
}

export async function loginCustomer({ usernameOrEmail, password }) {
  const data = await apiFetch("/api/customer/login", {
    method: "POST",
    body: JSON.stringify({ usernameOrEmail, password }),
  });

  if (data.token) {
    setStoredToken(data.token);
    setStoredUser(data.user);
  }
  return data;
}

export async function logoutCustomer() {
  const token = getStoredToken();
  try {
    if (token) {
      await apiFetch("/api/customer/logout", { method: "POST" });
    }
  } catch {
  } finally {
    clearAuth();
  }
}

export async function getCustomerProfile() {
  const data = await apiFetch("/api/customer/me");
  if (data.user) {
    setStoredUser(data.user);
  }
  return data;
}

// ==========================================
// Tenant / Bot Management
// ==========================================

export async function getCustomerTenants() {
  return await apiFetch("/api/customer/tenants");
}

export async function getCustomerTenant(tenantId) {
  return await apiFetch(`/api/customer/tenants/${encodeURIComponent(tenantId)}`);
}

export async function startCustomerBot(tenantId) {
  return await apiFetch(`/api/customer/tenants/${encodeURIComponent(tenantId)}/start`, {
    method: "POST",
  });
}

export async function stopCustomerBot(tenantId) {
  return await apiFetch(`/api/customer/tenants/${encodeURIComponent(tenantId)}/stop`, {
    method: "POST",
  });
}

export async function reauthCustomerBot(tenantId) {
  return await apiFetch(`/api/customer/tenants/${encodeURIComponent(tenantId)}/reauth`, {
    method: "POST",
  });
}

export async function getCustomerBotLogs(tenantId, limit = 50) {
  return await apiFetch(`/api/customer/tenants/${encodeURIComponent(tenantId)}/logs?limit=${limit}`);
}

export async function getCustomerBotPairing(tenantId) {
  return await apiFetch(`/api/customer/tenants/${encodeURIComponent(tenantId)}/pairing`);
}

export async function getSystemFeatures() {
  return await apiFetch("/api/customer/system-features");
}

export async function requestCustomerPairingCode(tenantId, phoneNumber) {
  return await apiFetch(`/api/customer/tenants/${encodeURIComponent(tenantId)}/pairing`, {
    method: "POST",
    body: JSON.stringify({ phoneNumber }),
  });
}

/**
 * Subscribes to real-time pairing events via SSE over authenticated fetch.
 * Returns an unsubscribe / abort function.
 */
export function subscribeToPairingEvents(tenantId, onEvent, onError) {
  const controller = new AbortController();
  const token = getStoredToken();
  const url = `${API_BASE_URL}/api/customer/tenants/${encodeURIComponent(tenantId)}/pairing/stream`;

  (async () => {
    try {
      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "text/event-stream",
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`SSE failed with status ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith("data:")) {
            try {
              const parsed = JSON.parse(trimmed.slice(5).trim());
              onEvent(parsed);
            } catch {}
          }
        }
      }
    } catch (err) {
      if (err.name !== "AbortError") {
        if (onError) onError(err);
      }
    }
  })();

  return () => {
    controller.abort();
  };
}
