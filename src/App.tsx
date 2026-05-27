import { useCallback, useEffect, useMemo, useState } from "react";

import { createAnalysis, fileUrl, getAnalysis, listAnalyses } from "./api";
import { MapWorkspace } from "./MapWorkspace";
import type { AnalysisRecord, BBox } from "./types";

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function formatNumber(value?: number | null, digits = 2) {
  if (value === null || value === undefined || Number.isNaN(value)) return "Pending";
  return value.toFixed(digits);
}

function StatusPill({ status }: { status: AnalysisRecord["status"] }) {
  return <span className={`status-pill status-${status}`}>{status}</span>;
}

export default function App() {
  const maxAnalysisDate = todayIso();
  const [bbox, setBbox] = useState<BBox | null>(null);
  const [requestedDate, setRequestedDate] = useState(todayIso());
  const [name, setName] = useState("");
  const [analyses, setAnalyses] = useState<AnalysisRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedAnalysis = useMemo(
    () => analyses.find((analysis) => analysis.id === selectedId) || null,
    [analyses, selectedId],
  );

  const refreshAnalyses = useCallback(async () => {
    const records = await listAnalyses();
    setAnalyses(records);
    if (!selectedId && records.length > 0) {
      setSelectedId(records[0].id);
    }
  }, [selectedId]);

  useEffect(() => {
    refreshAnalyses().catch((err) => setError(err.message));
  }, [refreshAnalyses]);

  useEffect(() => {
    if (!selectedAnalysis || !["queued", "running"].includes(selectedAnalysis.status)) return;

    const interval = window.setInterval(async () => {
      try {
        const updated = await getAnalysis(selectedAnalysis.id);
        setAnalyses((current) =>
          current.map((item) => (item.id === updated.id ? updated : item)),
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to refresh analysis.");
      }
    }, 3000);

    return () => window.clearInterval(interval);
  }, [selectedAnalysis]);

  async function handleCreate() {
    if (!bbox) {
      setError("Draw an area on the map first.");
      return;
    }

    setIsCreating(true);
    setError(null);
    try {
      const created = await createAnalysis({
        name: name.trim() || null,
        requested_date: requestedDate,
        bbox,
      });
      setAnalyses((current) => [created, ...current]);
      setSelectedId(created.id);
      setName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create analysis.");
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-block">
          <h1>SentiFloodResQ</h1>
          <p>Satellite flood response workspace</p>
        </div>

        <section className="panel">
          <div className="panel-title">New Analysis</div>
          <label>
            Name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Optional"
            />
          </label>
          <label>
            Date
            <input
              type="date"
              max={maxAnalysisDate}
              value={requestedDate}
              onChange={(event) => setRequestedDate(event.target.value)}
            />
          </label>
          <button className="primary-button" onClick={handleCreate} disabled={isCreating}>
            {isCreating ? "Creating..." : "Run Analysis"}
          </button>
          {bbox ? (
            <div className="bbox-readout">
              {bbox.west.toFixed(4)}, {bbox.south.toFixed(4)} to {bbox.east.toFixed(4)},{" "}
              {bbox.north.toFixed(4)}
            </div>
          ) : (
            <div className="bbox-readout muted">Draw a rectangle on the map.</div>
          )}
        </section>

        {error && <div className="error-box">{error}</div>}

        <section className="history">
          <div className="panel-title">Analyses</div>
          <div className="analysis-list">
            {analyses.map((analysis) => (
              <button
                key={analysis.id}
                className={`analysis-card ${analysis.id === selectedId ? "active" : ""}`}
                onClick={() => setSelectedId(analysis.id)}
              >
                <div>
                  <strong>{analysis.name || `Analysis ${analysis.id.slice(0, 8)}`}</strong>
                  <span>{analysis.requested_date}</span>
                </div>
                <StatusPill status={analysis.status} />
              </button>
            ))}
          </div>
        </section>

        <footer className="app-footer">
          <span>Deployed by Shweta Roshia</span>
          <strong>AIResQ Climsols Pvt Ltd</strong>
        </footer>
      </aside>

      <main className="workspace">
        <MapWorkspace selectedAnalysis={selectedAnalysis} onBboxChange={setBbox} />

        {selectedAnalysis && (
          <section className="result-panel">
            <div className="result-header">
              <div>
                <h2>{selectedAnalysis.name || `Analysis ${selectedAnalysis.id.slice(0, 8)}`}</h2>
                <p>
                  Requested {selectedAnalysis.requested_date}
                  {selectedAnalysis.captured_date
                    ? `, satellite ${selectedAnalysis.captured_date}`
                    : ""}
                </p>
              </div>
              <StatusPill status={selectedAnalysis.status} />
            </div>

            <div className="result-grid">
              <div>
                <span>Flood Area</span>
                <strong>{formatNumber(selectedAnalysis.flood_area_sq_km)} sq km</strong>
              </div>
              <div>
                <span>Total AOI</span>
                <strong>{formatNumber(selectedAnalysis.total_area_sq_km)} sq km</strong>
              </div>
              <div>
                <span>Cloud</span>
                <strong>{formatNumber(selectedAnalysis.cloud_percentage)}%</strong>
              </div>
              <div>
                <span>Stage</span>
                <strong>{selectedAnalysis.stage || selectedAnalysis.status}</strong>
              </div>
            </div>

            {selectedAnalysis.status === "failed" && (
              <pre className="error-details">{selectedAnalysis.error}</pre>
            )}

            {selectedAnalysis.status === "completed" && (
              <div className="download-row">
                {selectedAnalysis.outputs.mask_png && (
                  <a href={fileUrl(selectedAnalysis.id, "mask_png")} target="_blank">
                    PNG Mask
                  </a>
                )}
                {selectedAnalysis.outputs.mask_tif && (
                  <a href={fileUrl(selectedAnalysis.id, "mask_tif")} target="_blank">
                    GeoTIFF
                  </a>
                )}
                {selectedAnalysis.outputs.satellite_png && (
                  <a href={fileUrl(selectedAnalysis.id, "satellite_png")} target="_blank">
                    Satellite Preview
                  </a>
                )}
                {selectedAnalysis.outputs.metadata_json && (
                  <a href={fileUrl(selectedAnalysis.id, "metadata_json")} target="_blank">
                    Metadata
                  </a>
                )}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
