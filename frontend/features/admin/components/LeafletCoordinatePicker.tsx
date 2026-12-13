'use client';

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface LeafletCoordinatePickerProps {
  lat: number;
  lng: number;
  onChange: (coords: { lat: number; lng: number }) => void;
  heightClass?: string;
}

export default function LeafletCoordinatePicker({
  lat,
  lng,
  onChange,
  heightClass = 'h-56',
}: LeafletCoordinatePickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const safeLat = Number.isFinite(lat) ? lat : 31.428;
    const safeLng = Number.isFinite(lng) ? lng : 34.375;

    const map = L.map(containerRef.current).setView([safeLat, safeLng], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 18,
    }).addTo(map);

    const marker = L.circleMarker([safeLat, safeLng], {
      radius: 9,
      color: '#03749E',
      fillColor: '#03749E',
      fillOpacity: 0.75,
      weight: 2,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const nextLat = Number(e.latlng.lat.toFixed(5));
      const nextLng = Number(e.latlng.lng.toFixed(5));
      marker.setLatLng([nextLat, nextLng]);
      onChange({ lat: nextLat, lng: nextLng });
    });

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mapRef.current && markerRef.current && Number.isFinite(lat) && Number.isFinite(lng)) {
      markerRef.current.setLatLng([lat, lng]);
    }
  }, [lat, lng]);

  return (
    <div className="space-y-1">
      <div
        ref={containerRef}
        className={`w-full ${heightClass} rounded-xl border border-brand-border overflow-hidden z-0`}
      />
      <p className="text-[11px] text-brand-muted m-0">
        انقر على الخريطة لتحديد الموقع بدقة ({lat.toFixed(5)}, {lng.toFixed(5)})
      </p>
    </div>
  );
}
