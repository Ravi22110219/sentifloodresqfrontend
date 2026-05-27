export type AnalysisStatus = "queued" | "running" | "completed" | "failed";

export interface BBox {
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface AnalysisCreate {
  name?: string | null;
  requested_date: string;
  bbox: BBox;
}

export interface AnalysisRecord {
  id: string;
  status: AnalysisStatus;
  stage?: string | null;
  name?: string | null;
  bbox: BBox;
  requested_date: string;
  captured_date?: string | null;
  cloud_percentage?: number | null;
  total_area_sq_km?: number | null;
  flood_area_sq_km?: number | null;
  flood_pixel_count?: number | null;
  shape?: number[] | null;
  model_version: string;
  output_dir: string;
  outputs: Record<string, string>;
  error?: string | null;
  created_at: string;
  updated_at: string;
  completed_at?: string | null;
  celery_task_id?: string | null;
}
