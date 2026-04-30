'use client';

import { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Spot, Companion,
  spotCoords, companionCoords, midpoint, distanceKm,
  naverRouteLink, kakaoRouteLink,
} from './lib';

type IconKind = 'spot' | 'companion' | 'midpoint';

function makeIcon(kind: IconKind, label: string) {
  const colors: Record<IconKind, { bg: string; ring: string; size: number; fontSize: number }> = {
    spot:      { bg: '#2f8a5e', ring: '#4cc38a', size: 30, fontSize: 14 },
    companion: { bg: '#c47432', ring: '#e0a96d', size: 26, fontSize: 11 },
    midpoint:  { bg: '#7a4ab0', ring: '#b48be3', size: 36, fontSize: 16 },
  };
  const { bg, ring, size, fontSize } = colors[kind];
  return L.divIcon({
    className: 'noji-marker',
    html: `<div style="
      width:${size}px;height:${size}px;border-radius:50%;
      background:${bg};border:3px solid ${ring};
      box-shadow:0 2px 8px rgba(0,0,0,.5);
      display:flex;align-items:center;justify-content:center;
      color:white;font-size:${fontSize}px;font-weight:700;
      white-space:nowrap;
    ">${label}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function FitBounds({ points }: { points: { lat: number; lng: number }[] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 11);
      return;
    }
    const bounds = L.latLngBounds(points.map(p => [p.lat, p.lng] as [number, number]));
    map.fitBounds(bounds, { padding: [50, 50], maxZoom: 12 });
  }, [points, map]);
  return null;
}

type Props = {
  spots: Spot[];
  companions: Companion[];
  recommendedSpotIds: string[];
};

export default function MapView({ spots, companions, recommendedSpotIds }: Props) {
  const spotsWithCoords = useMemo(
    () => spots.map(s => ({ s, c: spotCoords(s) })).filter((x): x is { s: Spot; c: { lat: number; lng: number } } => !!x.c),
    [spots],
  );
  const compsWithCoords = useMemo(
    () => companions.map(c => ({ c, p: companionCoords(c) })).filter((x): x is { c: Companion; p: { lat: number; lng: number } } => !!x.p),
    [companions],
  );
  const mid = useMemo(
    () => midpoint(compsWithCoords.map(x => x.p)),
    [compsWithCoords],
  );

  const allPoints = useMemo(() => [
    ...spotsWithCoords.map(x => x.c),
    ...compsWithCoords.map(x => x.p),
    ...(mid ? [mid] : []),
  ], [spotsWithCoords, compsWithCoords, mid]);

  const recSet = new Set(recommendedSpotIds);

  return (
    <MapContainer
      center={[36.5, 127.8]}
      zoom={7}
      style={{ height: '100%', width: '100%' }}
      scrollWheelZoom
      preferCanvas
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitBounds points={allPoints} />

      {spotsWithCoords.map(({ s, c }) => {
        const rank = recommendedSpotIds.indexOf(s.id);
        const label = rank === 0 ? '👑' : rank > -1 ? `${rank + 1}` : '🏕';
        const distFromMid = mid ? distanceKm(mid, c) : null;
        return (
          <Marker
            key={s.id}
            position={[c.lat, c.lng]}
            icon={makeIcon('spot', label)}
            zIndexOffset={recSet.has(s.id) ? 1000 : 0}
          >
            <Popup>
              <div style={{ minWidth: 200, fontFamily: 'inherit' }}>
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 2 }}>
                  {rank === 0 && '👑 '}{s.name}
                </div>
                <div style={{ color: '#666', fontSize: 12, marginBottom: 6 }}>
                  {s.region || '지역 미지정'} · {s.address}
                </div>
                {distFromMid != null && (
                  <div style={{ fontSize: 12, color: '#444', marginBottom: 4 }}>
                    중간지점에서 <strong>{distFromMid.toFixed(1)}km</strong>
                  </div>
                )}
                {compsWithCoords.length > 0 && (
                  <div style={{ fontSize: 11, color: '#666', marginBottom: 8 }}>
                    {compsWithCoords.map(({ c: comp, p }) => (
                      <span key={comp.id} style={{ marginRight: 6 }}>
                        {comp.name} {distanceKm(p, c).toFixed(0)}km
                      </span>
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  <a
                    href={`https://map.naver.com/p/search/${encodeURIComponent(s.name)}?c=${c.lng},${c.lat},14,0,0,0,dh`}
                    target="_blank" rel="noopener noreferrer"
                    style={{ background: '#03c75a', color: '#fff', padding: '5px 10px', borderRadius: 6, textDecoration: 'none', fontSize: 12 }}
                  >네이버지도</a>
                  <a
                    href={`https://map.kakao.com/link/map/${encodeURIComponent(s.name)},${c.lat},${c.lng}`}
                    target="_blank" rel="noopener noreferrer"
                    style={{ background: '#fee500', color: '#000', padding: '5px 10px', borderRadius: 6, textDecoration: 'none', fontSize: 12 }}
                  >카카오맵</a>
                </div>
              </div>
            </Popup>
          </Marker>
        );
      })}

      {compsWithCoords.map(({ c, p }) => (
        <Marker key={c.id} position={[p.lat, p.lng]} icon={makeIcon('companion', c.name)}>
          <Popup>
            <div style={{ fontFamily: 'inherit' }}>
              <strong>{c.name}</strong>
              <div style={{ color: '#666', fontSize: 12 }}>{c.location}</div>
            </div>
          </Popup>
        </Marker>
      ))}

      {mid && (
        <Marker position={[mid.lat, mid.lng]} icon={makeIcon('midpoint', '★')}>
          <Popup>
            <div style={{ fontFamily: 'inherit' }}>
              <strong>중간지점</strong>
              <div style={{ color: '#666', fontSize: 12 }}>
                동행자 {compsWithCoords.length}명의 평균 좌표
              </div>
            </div>
          </Popup>
        </Marker>
      )}
    </MapContainer>
  );
}
