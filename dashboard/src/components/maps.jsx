import L from 'leaflet';
import { useEffect } from 'react';
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet';
import { METER } from '../lib/labels';

export const CASABLANCA = [33.585, -7.625];

export function BaseMap({ children, center = CASABLANCA, zoom = 13, className = 'h-80' }) {
  return (
    <MapContainer center={center} zoom={zoom} scrollWheelZoom className={`w-full rounded-2xl ring-1 ring-stone-900/10 ${className}`}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {children}
    </MapContainer>
  );
}

/** Ajuste la vue sur un ensemble de points. */
export function FitBounds({ points, padding = 30 }) {
  const map = useMap();
  const key = JSON.stringify(points?.length ? [points[0], points[points.length - 1], points.length] : null);
  useEffect(() => {
    if (points?.length > 1) map.fitBounds(points, { padding: [padding, padding] });
    else if (points?.length === 1) map.setView(points[0], 15);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}

function taxiIcon(taxi) {
  const state = !taxi.online ? 'offline' : taxi.position?.meter_status ?? 'offline';
  const { color, label } = METER[state] ?? METER.offline;
  const num = taxi.label.replace(/\D+/g, '') || taxi.id;
  return L.divIcon({
    className: 'taxi-pin',
    iconSize: [86, 44],
    iconAnchor: [43, 44],
    html: `
      <div style="display:flex;flex-direction:column;align-items:center">
        <div style="background:${color};color:#fff;border:2px solid #fff;border-radius:10px;padding:2px 7px;font:600 11px system-ui;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.35)">
          🚕 ${num} · ${label}
        </div>
        <div style="width:10px;height:10px;margin-top:-3px;background:${color};border:2px solid #fff;border-radius:50%;box-shadow:0 1px 3px rgba(0,0,0,.4)"></div>
      </div>`,
  });
}

export function TaxiMarker({ taxi, onClick }) {
  if (!taxi.position) return null;
  return (
    <Marker
      position={[taxi.position.lat, taxi.position.lng]}
      icon={taxiIcon(taxi)}
      eventHandlers={onClick ? { click: () => onClick(taxi) } : undefined}
    />
  );
}

export function Route({ points, color = '#b91c1c', dashed = false }) {
  if (!points?.length) return null;
  return (
    <>
      <Polyline positions={points} pathOptions={{ color, weight: 4, opacity: 0.85, dashArray: dashed ? '8 8' : undefined }} />
      <CircleMarker center={points[0]} radius={7} pathOptions={{ color: '#fff', weight: 2, fillColor: '#0ca30c', fillOpacity: 1 }}>
        <Tooltip>Départ</Tooltip>
      </CircleMarker>
      <CircleMarker center={points[points.length - 1]} radius={7} pathOptions={{ color: '#fff', weight: 2, fillColor: '#d03b3b', fillOpacity: 1 }}>
        <Tooltip>Arrivée</Tooltip>
      </CircleMarker>
    </>
  );
}
