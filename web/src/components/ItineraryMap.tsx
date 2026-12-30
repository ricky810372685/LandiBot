import { loadGoogleMapsSdk } from '../services/mapsSdk';
import { apiRoot, isBackendConnected } from '../services/api';
import { useI18n } from '../i18n';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { GeoPoint, GoogleMapsSettings, ItineraryDay, ItineraryStop } from '../types/landi';

interface ItineraryMapProps {
  currentDay: ItineraryDay;
  activeStopId: string;
  onSelectStop: (visitId: string) => void;
  onOpenBaseStay: () => void;
  googleMapsSettings: GoogleMapsSettings;
}

/* Minimal ambient Google Maps type shims so we need zero external @types packages */
interface GMapLatLngLiteral {
  lat: number;
  lng: number;
}

interface GMapNamespace {
  maps: {
    Map: new (el: HTMLElement, opts: Record<string, unknown>) => GMapInstance;
    Marker: new (opts: Record<string, unknown>) => GMapMarker;
    Polyline: new (opts: Record<string, unknown>) => GMapPolyline;
    LatLngBounds: new () => GMapLatLngBounds;
    Point: new (x: number, y: number) => unknown;
    Size: new (w: number, h: number) => unknown;
  };
}

interface GMapInstance {
  fitBounds(bounds: GMapLatLngBounds, padding?: number | Record<string, number>): void;
  panTo(latLng: GMapLatLngLiteral): void;
  setZoom(zoom: number): void;
  getZoom(): number | undefined;
}

interface GMapMarker {
  setMap(map: GMapInstance | null): void;
  addListener(event: string, cb: () => void): void;
}

interface GMapPolyline {
  setMap(map: GMapInstance | null): void;
}

interface GMapLatLngBounds {
  extend(latLng: GMapLatLngLiteral): void;
}

declare global {
  interface Window {
    google?: GMapNamespace;
    gm_authFailure?: () => void;
  }
}

/** Light Editorial Gallery muted architectural style for Google Maps */
const EDITORIAL_MAP_STYLES = [
  { elementType: 'geometry', stylers: [{ color: '#ECEAE3' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#7D7B76' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#F7F6F2' }, { weight: 2.5 }] },
  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#E3E7DE' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', stylers: [{ visibility: 'simplified' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#DFE4DA' }] },
  { featureType: 'poi.park', elementType: 'labels.text.fill', stylers: [{ color: '#8C9386' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#F7F6F2' }] },
  { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#F2EFE8' }] },
  { featureType: 'road.highway', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'road.local', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit.station', elementType: 'labels.text.fill', stylers: [{ color: '#8B8983' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#CCD8DF' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#8B9AA4' }] },
];

function canvasToKyotoGeo(coords: { x: number; y: number }): GeoPoint {
  const lng = 135.752 + ((coords.x - 60) / 480) * 0.044;
  const lat = 35.024 - ((coords.y - 80) / 560) * 0.042;
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

function getStopGeo(stop: Pick<ItineraryStop, 'geo' | 'coords'>): GeoPoint {
  if (stop.geo && Number.isFinite(stop.geo.lat) && Number.isFinite(stop.geo.lng)) {
    return stop.geo;
  }
  return canvasToKyotoGeo(stop.coords);
}

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function buildHousePinSvg(): string {
  return svgDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
      <circle cx="14" cy="14" r="12" fill="#5C5B58"/>
      <path d="M9 14.5L14 9.8L19 14.5M10.4 13.2V18.2H17.6V13.2" stroke="#FFFFFF" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`
  );
}

function buildInactiveDotSvg(): string {
  return svgDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 22 22" fill="none">
      <circle cx="11" cy="11" r="6.5" fill="#FFFFFF" stroke="#141413" stroke-width="2.2"/>
    </svg>`
  );
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildActivePinSvg(title: string): { url: string; width: number; height: number; anchorX: number; anchorY: number } {
  const display = title.length > 30 ? `${title.slice(0, 29)}…` : title;
  const pillW = Math.max(96, Math.min(240, display.length * 7 + 28));
  const dotX = 24;
  const dotY = 24;
  const pillX = dotX + 18;
  const totalW = pillX + pillW + 4;
  const totalH = 48;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}" fill="none">
    <circle cx="${dotX}" cy="${dotY}" r="22" fill="rgba(20,20,19,0.10)"/>
    <circle cx="${dotX}" cy="${dotY}" r="8.5" fill="#141413"/>
    <circle cx="${dotX}" cy="${dotY}" r="3" fill="#FFFFFF"/>
    <rect x="${pillX}" y="${dotY - 14}" width="${pillW}" height="28" rx="14" fill="#141413"/>
    <text x="${pillX + pillW / 2}" y="${dotY + 4}" text-anchor="middle" fill="#FFFFFF" font-family="-apple-system,BlinkMacSystemFont,sans-serif" font-size="11.5" font-weight="500">${escapeXml(display)}</text>
  </svg>`;

  return { url: svgDataUrl(svg), width: totalW, height: totalH, anchorX: dotX, anchorY: dotY };
}

export const ItineraryMap: React.FC<ItineraryMapProps> = ({
  currentDay,
  activeStopId,
  onSelectStop,
  onOpenBaseStay,
  googleMapsSettings,
}) => {
  const { t, stopTitle, stayName } = useI18n();
  const apiKey = googleMapsSettings.apiKey.trim();
  const wantsGoogleMaps = Boolean((apiKey || (isBackendConnected && googleMapsSettings.apiKeySet)) && googleMapsSettings.enableMapsJs);

  const [sdkState, setSdkState] = useState<'idle' | 'ready' | 'failed'>('idle');
  const mapHostRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<GMapInstance | null>(null);
  const markersRef = useRef<GMapMarker[]>([]);
  const polylinesRef = useRef<GMapPolyline[]>([]);
  const lastFittedDayRef = useRef<string>('');

  // Load Google Maps JS SDK only when user has configured an API Key & enabled Maps JS
  useEffect(() => {
    if (!wantsGoogleMaps) {
      setSdkState('idle');
      mapInstanceRef.current = null;
      return;
    }

    let cancelled = false;
    const prevAuthFailure = window.gm_authFailure;
    window.gm_authFailure = () => {
      prevAuthFailure?.();
      if (!cancelled) setSdkState('failed');
    };

    void loadGoogleMapsSdk(apiKey, googleMapsSettings.language, isBackendConnected ? apiRoot : null).then((ok) => {
      if (!cancelled) setSdkState(ok ? 'ready' : 'failed');
    });

    return () => {
      cancelled = true;
    };
  }, [apiKey, googleMapsSettings.language, wantsGoogleMaps]);

  const useLiveGoogleMap = wantsGoogleMaps && sdkState === 'ready' && Boolean(window.google?.maps);

  const fitCurrentDay = () => {
    const map = mapInstanceRef.current;
    const gm = window.google?.maps;
    if (!map || !gm) return;
    const bounds = new gm.LatLngBounds();
    const baseGeo = getStopGeo(currentDay.baseStay);
    bounds.extend(baseGeo);
    currentDay.stops.forEach((s) => bounds.extend(getStopGeo(s)));
    map.fitBounds(bounds, { top: 64, right: 96, bottom: 56, left: 48 });
  };

  // Mount & sync Google Map overlays
  useEffect(() => {
    if (!useLiveGoogleMap || !mapHostRef.current || !window.google?.maps) return;
    const gm = window.google.maps;

    if (!mapInstanceRef.current) {
      const baseGeo = getStopGeo(currentDay.baseStay);
      mapInstanceRef.current = new gm.Map(mapHostRef.current, {
        center: baseGeo,
        zoom: 14,
        styles: EDITORIAL_MAP_STYLES,
        disableDefaultUI: true,
        clickableIcons: false,
        gestureHandling: 'greedy',
        backgroundColor: '#ECEAE3',
      });
      lastFittedDayRef.current = '';
    }

    const map = mapInstanceRef.current;

    // Clear previous markers & polylines
    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = [];
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    const baseGeo = getStopGeo(currentDay.baseStay);
    const stopGeos = currentDay.stops.map((s) => ({ stop: s, geo: getStopGeo(s) }));

    // Dashed full-day route polyline
    if (stopGeos.length > 0) {
      const fullPath = [baseGeo, ...stopGeos.map((x) => x.geo)];
      const dashedRoute = new gm.Polyline({
        path: fullPath,
        strokeOpacity: 0,
        icons: [
          {
            icon: {
              path: 'M 0,-1 0,1',
              strokeOpacity: 0.72,
              strokeColor: '#141413',
              scale: 2.2,
            },
            offset: '0',
            repeat: '11px',
          },
        ],
        map,
      });
      polylinesRef.current.push(dashedRoute);
    }

    // Highlighted active leg polyline
    const activeIdx = stopGeos.findIndex((x) => x.stop.visitId === activeStopId);
    if (activeIdx >= 0) {
      const fromGeo = activeIdx === 0 ? baseGeo : stopGeos[activeIdx - 1].geo;
      const toGeo = stopGeos[activeIdx].geo;
      const activeLeg = new gm.Polyline({
        path: [fromGeo, toGeo],
        strokeColor: '#141413',
        strokeOpacity: 1,
        strokeWeight: 2.8,
        map,
      });
      polylinesRef.current.push(activeLeg);
    }

    // Base Stay House Pin
    const stayMarker = new gm.Marker({
      position: baseGeo,
      map,
      title: stayName(currentDay.baseStay.name),
      icon: {
        url: buildHousePinSvg(),
        scaledSize: new gm.Size(28, 28),
        anchor: new gm.Point(14, 14),
      },
      zIndex: 5,
    });
    stayMarker.addListener('click', onOpenBaseStay);
    markersRef.current.push(stayMarker);

    // Stop Pins (zero numbers)
    stopGeos.forEach(({ stop, geo }) => {
      const isActive = stop.visitId === activeStopId;
      if (isActive) {
        const activeIcon = buildActivePinSvg(stopTitle(stop));
        const marker = new gm.Marker({
          position: geo,
          map,
          title: `${stop.time} · ${stopTitle(stop)}`,
          icon: {
            url: activeIcon.url,
            scaledSize: new gm.Size(activeIcon.width, activeIcon.height),
            anchor: new gm.Point(activeIcon.anchorX, activeIcon.anchorY),
          },
          zIndex: 20,
        });
        markersRef.current.push(marker);
      } else {
        const marker = new gm.Marker({
          position: geo,
          map,
          title: `${stop.time} · ${stopTitle(stop)}`,
          icon: {
            url: buildInactiveDotSvg(),
            scaledSize: new gm.Size(22, 22),
            anchor: new gm.Point(11, 11),
          },
          zIndex: 10,
        });
        marker.addListener('click', () => onSelectStop(stop.visitId));
        markersRef.current.push(marker);
      }
    });

    // Fit bounds on day switch; gently pan to active stop within same day
    if (lastFittedDayRef.current !== currentDay.dateIso) {
      lastFittedDayRef.current = currentDay.dateIso;
      const bounds = new gm.LatLngBounds();
      bounds.extend(baseGeo);
      stopGeos.forEach(({ geo }) => bounds.extend(geo));
      map.fitBounds(bounds, { top: 64, right: 96, bottom: 56, left: 48 });
    } else if (activeIdx >= 0) {
      map.panTo(stopGeos[activeIdx].geo);
    }
  }, [activeStopId, currentDay, onOpenBaseStay, onSelectStop, useLiveGoogleMap, stopTitle, stayName]);

  // Offline SVG quadratic-curve route calculations (pixel-identical to original editorial map)
  const routePoints = useMemo(() => {
    if (!currentDay) return '';
    const pts = [currentDay.baseStay.coords, ...currentDay.stops.map((s) => s.coords)];
    if (pts.length < 2) return '';
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const cur = pts[i];
      const cx = (prev.x + cur.x) / 2 + (i % 2 === 0 ? 18 : -14);
      const cy = (prev.y + cur.y) / 2 + (i % 2 === 0 ? -12 : 16);
      d += ` Q ${cx} ${cy}, ${cur.x} ${cur.y}`;
    }
    return d;
  }, [currentDay]);

  const activeLegPath = useMemo(() => {
    if (!currentDay || currentDay.stops.length === 0) return '';
    const activeStopIndex = Math.max(
      0,
      currentDay.stops.findIndex((s) => s.visitId === activeStopId)
    );
    const from =
      activeStopIndex === 0
        ? currentDay.baseStay.coords
        : currentDay.stops[activeStopIndex - 1].coords;
    const to = currentDay.stops[activeStopIndex].coords;
    const cx = (from.x + to.x) / 2 + (activeStopIndex % 2 === 0 ? -14 : 18);
    const cy = (from.y + to.y) / 2 + (activeStopIndex % 2 === 0 ? 16 : -12);
    return `M ${from.x} ${from.y} Q ${cx} ${cy}, ${to.x} ${to.y}`;
  }, [activeStopId, currentDay]);

  if (useLiveGoogleMap) {
    return (
      <aside className="it-map-col" aria-label={t('当日路线地图')}>
        <div ref={mapHostRef} className="it-map-gmap-canvas" />
        <div className="it-map-top-btns">
          <button
            type="button"
            className="it-m-btn"
            title={t('居中全天路线')}
            aria-label={t('居中全天路线')}
            onClick={fitCurrentDay}
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
              <circle cx="8" cy="8" r="3" stroke="currentColor" strokeWidth="1.5" />
              <path
                d="M8 1.5V3.5M8 12.5V14.5M1.5 8H3.5M12.5 8H14.5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
          <button
            type="button"
            className="it-m-btn"
            title={t('放大地图')}
            aria-label={t('放大地图')}
            onClick={() => {
              const z = mapInstanceRef.current?.getZoom() ?? 14;
              mapInstanceRef.current?.setZoom(Math.min(18, z + 1));
            }}
          >
            +
          </button>
          <button
            type="button"
            className="it-m-btn"
            title={t('缩小地图')}
            aria-label={t('缩小地图')}
            onClick={() => {
              const z = mapInstanceRef.current?.getZoom() ?? 14;
              mapInstanceRef.current?.setZoom(Math.max(11, z - 1));
            }}
          >
            −
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside className="it-map-col" aria-label={t('当日路线地图')}>
      <svg
        className="it-map-svg"
        viewBox="0 0 600 720"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <rect width="600" height="720" fill="#ECEAE3" />

        {/* Higashiyama hills & parklands */}
        <path
          d="M 430 0 L 600 0 L 600 720 L 472 720 C 442 590, 460 440, 438 310 C 418 190, 448 95, 430 0 Z"
          fill="#DFE4DA"
        />
        <path
          d="M 280 410 C 335 392, 405 415, 425 485 C 440 545, 378 592, 318 566 C 272 544, 248 430, 280 410 Z"
          fill="#E3E7DE"
        />
        <path
          d="M 255 95 C 315 80, 375 112, 388 170 C 398 220, 336 248, 282 228 C 242 212, 222 110, 255 95 Z"
          fill="#E3E7DE"
        />

        {/* Kamo River */}
        <path
          d="M 122 -10 C 110 180, 142 365, 118 565 C 106 645, 96 690, 90 740"
          stroke="#CCD8DF"
          strokeWidth="28"
          strokeLinecap="round"
        />

        {/* Clean Machiya Street Grid */}
        <g stroke="#F7F6F2" strokeWidth="1.8">
          <line x1="0" y1="95" x2="445" y2="95" />
          <line x1="0" y1="190" x2="460" y2="190" />
          <line x1="0" y1="285" x2="485" y2="285" />
          <line x1="0" y1="380" x2="495" y2="380" />
          <line x1="0" y1="475" x2="488" y2="475" />
          <line x1="0" y1="570" x2="480" y2="570" />
          <line x1="60" y1="0" x2="60" y2="720" />
          <line x1="190" y1="0" x2="190" y2="720" />
          <line x1="276" y1="0" x2="276" y2="720" />
          <line x1="364" y1="0" x2="364" y2="720" />
        </g>
        <g stroke="#FFFFFF" strokeWidth="3.8" opacity="0.78">
          <line x1="0" y1="285" x2="495" y2="285" />
          <line x1="276" y1="0" x2="276" y2="720" />
          <line x1="364" y1="0" x2="364" y2="580" />
        </g>

        {/* Quiet District Labels */}
        <text x="68" y="264" fill="#999A95" fontSize="11" letterSpacing="4">
          {t('鸭川')}
        </text>
        <text x="294" y="160" fill="#999A95" fontSize="12" letterSpacing="4">
          {t('祇园')}
        </text>
        <text x="488" y="218" fill="#8C9386" fontSize="12" letterSpacing="4">
          {t('东山区')}
        </text>
        <text x="448" y="520" fill="#8C9386" fontSize="11" letterSpacing="4">
          {t('清水寺')}
        </text>

        {/* Full Day Dashed Route */}
        {routePoints && (
          <path
            d={routePoints}
            stroke="#141413"
            strokeWidth="2.2"
            strokeDasharray="5 6"
            strokeLinecap="round"
            opacity="0.72"
          />
        )}

        {/* Highlighted Active Leg */}
        {activeLegPath && (
          <path
            d={activeLegPath}
            stroke="#141413"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        )}

        {/* Base Hotel Pin */}
        <g
          transform={`translate(${currentDay.baseStay.coords.x}, ${currentDay.baseStay.coords.y})`}
          className="it-map-pin"
          onClick={onOpenBaseStay}
        >
          <title>{stayName(currentDay.baseStay.name)}</title>
          <circle r="12" fill="#5C5B58" />
          <path
            d="M -5 0.5 L 0 -4.2 L 5 0.5 M -3.6 -0.8 V 4.2 H 3.6 V -0.8"
            stroke="#FFFFFF"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </g>

        {/* Inactive Stop Pins */}
        {currentDay.stops.map((stop) => {
          if (stop.visitId === activeStopId) return null;
          return (
            <g
              key={stop.visitId}
              transform={`translate(${stop.coords.x}, ${stop.coords.y})`}
              className="it-map-pin"
              onClick={() => onSelectStop(stop.visitId)}
            >
              <title>{stop.time + ' · ' + stopTitle(stop)}</title>
              <circle r="12" fill="transparent" />
              <circle r="6.5" fill="#FFFFFF" stroke="#141413" strokeWidth="2" />
            </g>
          );
        })}

        {/* Active Stop Pin with Floating Pill (auto-flips to avoid clipping) */}
        {currentDay.stops.map((stop) => {
          if (stop.visitId !== activeStopId) return null;
          const pillWidth = Math.max(96, Math.min(240, stopTitle(stop).length * 7 + 28));
          const pillOnLeft = stop.coords.x + 20 + pillWidth > 460;
          const pillX = pillOnLeft ? -(pillWidth + 18) : 18;

          return (
            <g
              key={stop.visitId}
              transform={`translate(${stop.coords.x}, ${stop.coords.y})`}
              className="it-map-pin"
            >
              <circle r="22" fill="rgba(20, 20, 19, 0.09)" />
              <circle r="8.5" fill="#141413" />
              <circle r="3" fill="#FFFFFF" />
              <rect x={pillX} y="-14" width={pillWidth} height="28" rx="14" fill="#141413" />
              <text
                x={pillX + pillWidth / 2}
                y="4"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="11"
                fontWeight="500"
              >
                {stopTitle(stop).length > 30 ? `${stopTitle(stop).slice(0, 29)}…` : stopTitle(stop)}
              </text>
            </g>
          );
        })}
      </svg>
    </aside>
  );
};
