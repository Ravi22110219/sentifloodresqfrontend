import { useEffect, useRef, useState } from "react";
import { importLibrary, setOptions } from "@googlemaps/js-api-loader";
import { Crosshair, Layers, Map as MapIcon, RotateCcw, Trash2 } from "lucide-react";

import { fileUrl } from "./api";
import type { AnalysisRecord, BBox } from "./types";

interface Props {
  selectedAnalysis: AnalysisRecord | null;
  onBboxChange: (bbox: BBox | null) => void;
}

type MapTypeId = "roadmap" | "satellite";

const DEFAULT_CENTER = { lat: 20.5937, lng: 78.9629 };
const DEFAULT_ZOOM = 5;
const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

let googleMapsConfigured = false;

function bboxToBounds(bbox: BBox): google.maps.LatLngBoundsLiteral {
  return {
    west: bbox.west,
    south: bbox.south,
    east: bbox.east,
    north: bbox.north,
  };
}

function boundsFromPoints(
  start: google.maps.LatLng,
  end: google.maps.LatLng,
): google.maps.LatLngBoundsLiteral {
  const south = Math.min(start.lat(), end.lat());
  const north = Math.max(start.lat(), end.lat());
  const west = Math.min(start.lng(), end.lng());
  const east = Math.max(start.lng(), end.lng());
  return { south, west, north, east };
}

function bboxFromBounds(bounds: google.maps.LatLngBounds): BBox {
  const northEast = bounds.getNorthEast();
  const southWest = bounds.getSouthWest();
  return {
    west: southWest.lng(),
    south: southWest.lat(),
    east: northEast.lng(),
    north: northEast.lat(),
  };
}

function hasArea(bounds: google.maps.LatLngBounds) {
  const bbox = bboxFromBounds(bounds);
  return Math.abs(bbox.east - bbox.west) > 0.0001 && Math.abs(bbox.north - bbox.south) > 0.0001;
}

export function MapWorkspace({ selectedAnalysis, onBboxChange }: Props) {
  const mapEl = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const mapsRef = useRef<google.maps.MapsLibrary | null>(null);
  const areaRectangleRef = useRef<google.maps.Rectangle | null>(null);
  const maskOverlayRef = useRef<google.maps.GroundOverlay | null>(null);
  const drawModeRef = useRef(false);
  const dragStartRef = useRef<google.maps.LatLng | null>(null);

  const [isReady, setIsReady] = useState(false);
  const [isDrawMode, setIsDrawMode] = useState(false);
  const [mapTypeId, setMapTypeId] = useState<MapTypeId>("satellite");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mapMessage, setMapMessage] = useState("Select the area tool, then drag on the map.");

  function clearArea() {
    areaRectangleRef.current?.setMap(null);
    areaRectangleRef.current = null;
  }

  function clearMask() {
    maskOverlayRef.current?.setMap(null);
    maskOverlayRef.current = null;
  }

  function drawRectangle(bounds: google.maps.LatLngBoundsLiteral, variant: "draft" | "result") {
    const maps = mapsRef.current;
    const map = mapRef.current;
    if (!maps || !map) return null;

    clearArea();
    const rectangle = new maps.Rectangle({
      bounds,
      map,
      clickable: false,
      strokeColor: variant === "draft" ? "#0f766e" : "#2563eb",
      strokeOpacity: 0.98,
      strokeWeight: 2,
      fillColor: variant === "draft" ? "#14b8a6" : "#3b82f6",
      fillOpacity: variant === "draft" ? 0.16 : 0.1,
    });
    areaRectangleRef.current = rectangle;
    return rectangle;
  }

  function handleResetView() {
    const map = mapRef.current;
    if (!map) return;
    map.setCenter(DEFAULT_CENTER);
    map.setZoom(DEFAULT_ZOOM);
    setMapMessage("Map reset to India.");
  }

  function handleClear() {
    clearArea();
    clearMask();
    onBboxChange(null);
    setIsDrawMode(false);
    setMapMessage("Area cleared.");
  }

  function handleMapTypeChange(nextMapTypeId: MapTypeId) {
    setMapTypeId(nextMapTypeId);
    mapRef.current?.setMapTypeId(nextMapTypeId);
  }

  useEffect(() => {
    drawModeRef.current = isDrawMode;
    mapRef.current?.setOptions({
      draggable: !isDrawMode,
      disableDoubleClickZoom: isDrawMode,
      draggableCursor: isDrawMode ? "crosshair" : undefined,
    });
    if (isDrawMode) {
      setMapMessage("Drag on the map to draw the analysis area.");
    }
  }, [isDrawMode]);

  useEffect(() => {
    let cancelled = false;
    const listeners: google.maps.MapsEventListener[] = [];

    async function initMap() {
      if (!mapEl.current || mapRef.current) return;

      if (!MAPS_API_KEY) {
        setLoadError("Set VITE_GOOGLE_MAPS_API_KEY to load Google Maps.");
        return;
      }

      try {
        if (!googleMapsConfigured) {
          setOptions({ key: MAPS_API_KEY, v: "weekly" });
          googleMapsConfigured = true;
        }

        const maps = (await importLibrary("maps")) as google.maps.MapsLibrary;
        if (cancelled || !mapEl.current) return;

        mapsRef.current = maps;
        const map = new maps.Map(mapEl.current, {
          center: DEFAULT_CENTER,
          zoom: DEFAULT_ZOOM,
          mapTypeId,
          clickableIcons: false,
          fullscreenControl: true,
          mapTypeControl: false,
          rotateControl: false,
          streetViewControl: false,
          gestureHandling: "greedy",
          backgroundColor: "#e5eef4",
        });

        mapRef.current = map;

        listeners.push(
          map.addListener("mousedown", (event: google.maps.MapMouseEvent) => {
            if (!drawModeRef.current || !event.latLng) return;

            dragStartRef.current = event.latLng;
            clearMask();
            drawRectangle(boundsFromPoints(event.latLng, event.latLng), "draft");
          }),
        );

        listeners.push(
          map.addListener("mousemove", (event: google.maps.MapMouseEvent) => {
            if (!drawModeRef.current || !dragStartRef.current || !event.latLng) return;
            areaRectangleRef.current?.setBounds(boundsFromPoints(dragStartRef.current, event.latLng));
          }),
        );

        listeners.push(
          map.addListener("mouseup", () => {
            if (!drawModeRef.current || !dragStartRef.current || !areaRectangleRef.current) return;

            const bounds = areaRectangleRef.current.getBounds();
            dragStartRef.current = null;
            setIsDrawMode(false);

            if (!bounds || !hasArea(bounds)) {
              clearArea();
              onBboxChange(null);
              setMapMessage("Draw a larger area.");
              return;
            }

            const bbox = bboxFromBounds(bounds);
            onBboxChange(bbox);
            map.fitBounds(bounds, 72);
            setMapMessage("Area selected. Run analysis from the left panel.");
          }),
        );

        setIsReady(true);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : "Google Maps could not load.");
      }
    }

    initMap();

    return () => {
      cancelled = true;
      listeners.forEach((listener) => listener.remove());
      clearArea();
      clearMask();
      mapRef.current = null;
      mapsRef.current = null;
      setIsReady(false);
    };
  }, [onBboxChange]);

  useEffect(() => {
    const map = mapRef.current;
    const maps = mapsRef.current;
    if (!isReady || !map || !maps || !selectedAnalysis) return;

    const bounds = bboxToBounds(selectedAnalysis.bbox);
    drawRectangle(bounds, "result");
    clearMask();
    map.fitBounds(bounds, 72);

    if (selectedAnalysis.status === "completed" && selectedAnalysis.outputs.mask_png) {
      const overlay = new maps.GroundOverlay(
        `${fileUrl(selectedAnalysis.id, "mask_png")}?v=${encodeURIComponent(
          selectedAnalysis.updated_at,
        )}`,
        bounds,
        { opacity: 0.68 },
      );
      overlay.setMap(map);
      maskOverlayRef.current = overlay;
      setMapMessage("Flood mask overlay is visible.");
    } else {
      setMapMessage(`Showing ${selectedAnalysis.status} analysis area.`);
    }
  }, [isReady, selectedAnalysis]);

  return (
    <div className="map-shell">
      <div className="map-surface" ref={mapEl} />

      <div className="map-toolbar" role="toolbar" aria-label="Map tools">
        <button
          className={`map-tool-button ${isDrawMode ? "active" : ""}`}
          title="Draw analysis area"
          aria-pressed={isDrawMode}
          onClick={() => setIsDrawMode((current) => !current)}
          disabled={!isReady}
        >
          <Crosshair size={18} />
          <span>Area</span>
        </button>
        <button
          className={`map-tool-button ${mapTypeId === "satellite" ? "active" : ""}`}
          title="Satellite basemap"
          aria-pressed={mapTypeId === "satellite"}
          onClick={() => handleMapTypeChange("satellite")}
          disabled={!isReady}
        >
          <Layers size={18} />
          <span>Satellite</span>
        </button>
        <button
          className={`map-tool-button ${mapTypeId === "roadmap" ? "active" : ""}`}
          title="Road map basemap"
          aria-pressed={mapTypeId === "roadmap"}
          onClick={() => handleMapTypeChange("roadmap")}
          disabled={!isReady}
        >
          <MapIcon size={18} />
          <span>Map</span>
        </button>
        <button className="map-tool-button" title="Reset view" onClick={handleResetView} disabled={!isReady}>
          <RotateCcw size={18} />
          <span>Reset</span>
        </button>
        <button className="map-tool-button" title="Clear area" onClick={handleClear} disabled={!isReady}>
          <Trash2 size={18} />
          <span>Clear</span>
        </button>
      </div>

      {loadError ? <div className="map-error">{loadError}</div> : <div className="map-hint">{mapMessage}</div>}
    </div>
  );
}
