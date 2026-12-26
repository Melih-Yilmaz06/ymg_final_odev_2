import type {
  AnalyzeResponse,
  ClearHistoryResponse,
  HealthResponse,
  HistoryFilter,
  HistoryListResponse,
  ModelsResponse,
  QuickCheckResponse,
} from "./types";

export const API_BASE_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, "") ||
  "http://127.0.0.1:8000";

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const body = await response.json();
    if (typeof body?.detail === "string") {
      return body.detail;
    }
    if (Array.isArray(body?.detail) && body.detail[0]?.msg) {
      return String(body.detail[0].msg);
    }
  } catch {
    // JSON parse edilemezse varsayılan mesaj döner
  }
  return `Sunucu hatası (HTTP ${response.status})`;
}

async function requestJson<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    const message = await parseErrorMessage(response);
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/api/health");
}

export function quickCheckQuery(
  query: string,
  signal?: AbortSignal
): Promise<QuickCheckResponse> {
  return requestJson<QuickCheckResponse>("/api/quick-check", {
    method: "POST",
    body: JSON.stringify({ query }),
    signal,
  });
}

export function analyzeQuery(query: string): Promise<AnalyzeResponse> {
  return requestJson<AnalyzeResponse>("/api/analyze", {
    method: "POST",
    body: JSON.stringify({ query }),
  });
}

export function fetchHistory(params?: {
  search?: string;
  filter?: HistoryFilter;
  limit?: number;
}): Promise<HistoryListResponse> {
  const qs = new URLSearchParams();
  if (params?.search && params.search.trim()) {
    qs.set("search", params.search.trim());
  }
  if (params?.filter && params.filter !== "all") {
    qs.set("filter", params.filter);
  }
  if (params?.limit) {
    qs.set("limit", String(params.limit));
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return requestJson<HistoryListResponse>(`/api/history${suffix}`);
}

export function clearHistory(): Promise<ClearHistoryResponse> {
  return requestJson<ClearHistoryResponse>("/api/history", {
    method: "DELETE",
  });
}

export function fetchModels(): Promise<ModelsResponse> {
  return requestJson<ModelsResponse>("/api/models");
}
