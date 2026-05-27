import type { AnalysisCreate, AnalysisRecord } from "./types";

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8002";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
  });

  if (!response.ok) {
    let message = `${response.status} ${response.statusText}`;
    try {
      const payload = await response.json();
      message = payload.detail || message;
    } catch {
      // Keep the HTTP status message.
    }
    throw new Error(message);
  }

  return response.json() as Promise<T>;
}

export function createAnalysis(payload: AnalysisCreate): Promise<AnalysisRecord> {
  return request<AnalysisRecord>("/api/v1/analyses", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function listAnalyses(): Promise<AnalysisRecord[]> {
  return request<AnalysisRecord[]>("/api/v1/analyses?limit=100");
}

export function getAnalysis(id: string): Promise<AnalysisRecord> {
  return request<AnalysisRecord>(`/api/v1/analyses/${id}`);
}

export function fileUrl(id: string, kind: "mask_png" | "mask_tif" | "satellite_png" | "metadata_json") {
  return `${API_BASE_URL}/api/v1/analyses/${id}/files/${kind}`;
}
