const API = import.meta.env.VITE_API_URL || "http://localhost:4000/api";
const BASE = API.replace(/\/api\/?$/, "");

async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  health: () => request(`${BASE}/health`),
  summary: () => request(`${API}/dashboard/summary`),
  transactions: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "" && v !== "ALL") {
        qs.set(k, String(v));
      }
    });
    const q = qs.toString();
    return request(`${API}/transactions${q ? `?${q}` : ""}`);
  },
  transactionDetail: (id) => request(`${API}/transactions/${encodeURIComponent(id)}`),
  analyze: (id) =>
    request(`${API}/recovery/analyze/${encodeURIComponent(id)}`, {
      method: "POST",
    }),
  process: (id) =>
    request(`${API}/recovery/process/${encodeURIComponent(id)}`, {
      method: "POST",
    }),
  processBatch: () =>
    request(`${API}/recovery/process-batch`, { method: "POST" }),
  review: (id, payload) =>
    request(`${API}/recovery/review/${encodeURIComponent(id)}`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  simulateEvent: (payload) =>
    request(`${API}/transactions/simulate`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  auditLogs: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "" && v !== "ALL") {
        qs.set(k, String(v));
      }
    });
    const q = qs.toString();
    return request(`${API}/audit${q ? `?${q}` : ""}`);
  },
  ragPlaybooks: () => request(`${API}/rag/playbooks`),
  ragQuery: (payload) =>
    request(`${API}/rag/query`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  reseed: () => request(`${API}/seed`, { method: "POST" }),
};
