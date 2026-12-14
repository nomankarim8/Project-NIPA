import { useEffect, useState } from "react";
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
} from "@vis.gl/react-google-maps";
import { ExternalLink, MapPin, Navigation, Star } from "lucide-react";
import type { MapCardData, MapPlaceItem } from "../types";

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";

interface MapsMiniCardProps {
  mapData: MapCardData;
  compact?: boolean;
}

function MapViewportInner({
  mapData,
  selectedPlace,
  onSelectPlace,
  compact,
}: {
  mapData: MapCardData;
  selectedPlace: MapPlaceItem | null;
  onSelectPlace: (place: MapPlaceItem) => void;
  compact: boolean;
}) {
  const status = useApiLoadingStatus();

  useEffect(() => {
    if (status === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
    }
  }, [status]);

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="h-32 rounded-lg border border-white/10 bg-black/50 flex items-center justify-center px-3 text-center text-xs text-white/60">
        Interactive map preview unavailable. Use the place &amp; directions links below.
      </div>
    );
  }

  const center = selectedPlace
    ? { lat: selectedPlace.lat, lng: selectedPlace.lng }
    : { lat: mapData.centerLat, lng: mapData.centerLng };

  return (
    <div
      className={`w-full rounded-lg overflow-hidden border border-white/15 relative ${
        compact ? "h-40" : "h-52"
      }`}
    >
      <GoogleMap
        defaultCenter={center}
        defaultZoom={mapData.places.length > 1 ? 13 : 14}
        mapId="DEMO_MAP_ID"
        gestureHandling="greedy"
        disableDefaultUI
        internalUsageAttributionIds={["gmp_mcp_codeassist_v1_aistudio"]}
        style={{ width: "100%", height: "100%" }}
      >
        {typeof mapData.userLat === "number" &&
          typeof mapData.userLng === "number" && (
            <AdvancedMarker
              position={{ lat: mapData.userLat, lng: mapData.userLng }}
              title="Your Location"
            >
              <Pin
                background="#06b6d4"
                borderColor="#0e7490"
                glyphColor="#03070b"
                scale={0.9}
              />
            </AdvancedMarker>
          )}

        {mapData.places.map((place, index) => {
          const isSelected = selectedPlace?.id === place.id;
          return (
            <AdvancedMarker
              key={place.id}
              position={{ lat: place.lat, lng: place.lng }}
              title={place.name}
              onClick={() => onSelectPlace(place)}
            >
              <Pin
                background={isSelected ? "#22d3ee" : "#8b5cf6"}
                borderColor={isSelected ? "#0891b2" : "#5b21b6"}
                glyphColor="#ffffff"
                glyphText={String(index + 1)}
                scale={isSelected ? 1.15 : 0.95}
              />
            </AdvancedMarker>
          );
        })}
      </GoogleMap>
    </div>
  );
}

export default function MapsMiniCard({
  mapData,
  compact = false,
}: MapsMiniCardProps) {
  const [selectedPlace, setSelectedPlace] = useState<MapPlaceItem | null>(
    mapData.places[0] ?? null
  );

  const activeDirectionsHref =
    selectedPlace?.directionsUri ||
    (selectedPlace
      ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
          `${selectedPlace.lat},${selectedPlace.lng}`
        )}`
      : undefined);

  return (
    <div className="mt-2 space-y-2">
      {MAPS_API_KEY && (
        <APIProvider apiKey={MAPS_API_KEY} libraries={["marker"]}>
          <MapViewportInner
            mapData={mapData}
            selectedPlace={selectedPlace}
            onSelectPlace={setSelectedPlace}
            compact={compact}
          />
        </APIProvider>
      )}

      {mapData.places.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap gap-1.5">
            {mapData.places.slice(0, 4).map((place, idx) => {
              const active = selectedPlace?.id === place.id;
              return (
                <button
                  key={place.id}
                  type="button"
                  onClick={() => setSelectedPlace(place)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors text-left max-w-full ${
                    active
                      ? "bg-cyan-500/20 border-cyan-400/45 text-cyan-100"
                      : "bg-white/[0.04] border-white/10 text-white/75 hover:bg-white/10"
                  }`}
                >
                  <span className="font-mono text-[10px] text-cyan-300 shrink-0">
                    {idx + 1}.
                  </span>
                  <span className="truncate max-w-[155px]">{place.name}</span>
                  {typeof place.rating === "number" && (
                    <span className="inline-flex items-center gap-0.5 text-amber-300 shrink-0">
                      <Star size={10} className="fill-amber-300" />
                      {place.rating.toFixed(1)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {selectedPlace && (
            <div className="rounded-lg border border-white/10 bg-black/45 px-2.5 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <MapPin size={12} className="text-cyan-300 shrink-0" />
                  <p className="text-xs font-medium text-white truncate">
                    {selectedPlace.name}
                  </p>
                  {typeof selectedPlace.openNow === "boolean" && (
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                        selectedPlace.openNow
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-rose-500/20 text-rose-300"
                      }`}
                    >
                      {selectedPlace.openNow ? "OPEN" : "CLOSED"}
                    </span>
                  )}
                </div>
                {selectedPlace.address && (
                  <p className="text-[11px] text-white/55 truncate mt-0.5">
                    {selectedPlace.address}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {activeDirectionsHref && (
                  <a
                    href={activeDirectionsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-500/25 hover:bg-cyan-500/35 border border-cyan-400/45 text-[11px] font-medium text-cyan-100 transition-colors"
                  >
                    <Navigation size={11} />
                    <span>Directions</span>
                  </a>
                )}
                {selectedPlace.mapsUri && (
                  <a
                    href={selectedPlace.mapsUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-white/75 hover:text-white transition-colors"
                    title="View on Google Maps"
                    aria-label="View on Google Maps"
                  >
                    <ExternalLink size={12} />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <p className="text-[10px] text-white/40 text-right font-mono">
        Map data · Google Maps
      </p>
    </div>
  );
}
