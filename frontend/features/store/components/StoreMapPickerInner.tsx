'use client';

import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { IconAlertTriangle, IconCheck, IconCrosshair, IconMap, IconX } from '@/components/ui/icons';
import 'leaflet/dist/leaflet.css';
import {
  isInsideGaza,
  getCurrentGpsPosition,
  matchNearestGazaCity,
  type LocationRegion,
} from '@/shared/lib/geolocation';

export interface LocationSelectPayload {
  lat: number;
  lng: number;
  suggestedCityId: string;
  suggestedCityName: string;
  suggestedGovernorateId: string;
  suggestedGovernorateName: string;
}

interface StoreMapPickerInnerProps {
  initialLat?: number;
  initialLng?: number;
  onLocationSelect: (payload: LocationSelectPayload | null) => void;
  allowedHubIds?: string[];
  regions?: LocationRegion[];
  error?: string;
  allowUnmatchedLocation?: boolean;
}

export default function StoreMapPickerInner({
  initialLat,
  initialLng,
  onLocationSelect,
  allowedHubIds = [],
  regions,
  error,
  allowUnmatchedLocation = false,
}: StoreMapPickerInnerProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  // Map is collapsed by default to save screen space
  const [isMapOpen, setIsMapOpen] = useState(false);

  const [currentCoords, setCurrentCoords] = useState<{ lat: number; lng: number } | null>(
    initialLat && initialLng ? { lat: initialLat, lng: initialLng } : null
  );
  const [isLocating, setIsLocating] = useState(false);
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [boundsError, setBoundsError] = useState<string | null>(null);

  // Custom Pin Icon for Sadeem
  const createPinIcon = () => {
    return L.divIcon({
      className: 'sadeem-map-pin-container',
      html: `
        <div style="position: relative; display: flex; align-items: center; justify-content: center; transform: translate(-50%, -100%);">
          <div style="position: absolute; width: 32px; height: 32px; border-radius: 50%; background-color: var(--sd-primary-glow, rgba(3, 116, 158, 0.22)); animation: ping 1.6s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
          <div style="width: 28px; height: 28px; border-radius: 50%; background-color: var(--brand-primary, #03749E); color: #FFFFFF; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(23, 23, 42, 0.25); border: 2px solid #FFFFFF;">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
              <circle cx="12" cy="10" r="3"></circle>
            </svg>
          </div>
        </div>
      `,
      iconSize: [0, 0],
      iconAnchor: [0, 0],
    });
  };

  // Centralized location validator & updater
  const handleLocationUpdate = (lat: number, lng: number) => {
    // 1. Outside Gaza Strip bounds check
    if (!isInsideGaza(lat, lng)) {
      setBoundsError(allowUnmatchedLocation && currentCoords
        ? 'الموقع المحدد خارج نطاق قطاع غزة المعتمد؛ بقيت نقطة الاستلام السابقة كما هي.'
        : 'الموقع المحدد يقع خارج نطاق قطاع غزة المعتمد.');
      if (allowUnmatchedLocation) {
        if (currentCoords) markerRef.current?.setLatLng([currentCoords.lat, currentCoords.lng]);
      } else {
        setCurrentCoords(null);
        onLocationSelect(null);
      }
      return false;
    }

    const matched = matchNearestGazaCity(lat, lng, regions);

    // 2. Dynamic Scope Check: Check against active hub governorates from DB
    const isAllowedHub = allowedHubIds.includes(matched.governorateId);
    if (!allowUnmatchedLocation && !isAllowedHub) {
      setBoundsError(
        `الموقع يقع في «${matched.governorateName || 'محافظة غير متاحة'}». التسجيل متاح حالياً للمحافظات النشطة ذات المركز المعتمد فقط.`
      );
      setCurrentCoords(null);
      onLocationSelect(null);
      return false;
    }

    // 3. Valid Central location
    setBoundsError(null);
    setCurrentCoords({ lat, lng });

    onLocationSelect({
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      suggestedCityId: matched.cityId,
      suggestedCityName: matched.cityName,
      suggestedGovernorateId: matched.governorateId,
      suggestedGovernorateName: matched.governorateName,
    });

    return true;
  };
  const updateLocationRef = useRef(handleLocationUpdate);
  updateLocationRef.current = handleLocationUpdate;

  // Initialize or re-render map when drawer opens
  useEffect(() => {
    if (!isMapOpen || !mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const defaultLat = currentCoords?.lat || initialLat || 31.418;
      const defaultLng = currentCoords?.lng || initialLng || 34.351;
      const defaultZoom = currentCoords ? 15 : 13;

      const map = L.map(mapContainerRef.current, {
        center: [defaultLat, defaultLng],
        zoom: defaultZoom,
        zoomControl: false,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 19,
      }).addTo(map);

      L.control.zoom({ position: 'bottomleft' }).addTo(map);

      // Marker initialization
      const marker = L.marker([defaultLat, defaultLng], {
        icon: createPinIcon(),
        draggable: true,
      }).addTo(map);

      marker.on('dragend', (e) => {
        const markerPos = (e.target as L.Marker).getLatLng();
        updateLocationRef.current(markerPos.lat, markerPos.lng);
      });

      map.on('click', (e: L.LeafletMouseEvent) => {
        marker.setLatLng(e.latlng);
        updateLocationRef.current(e.latlng.lat, e.latlng.lng);
      });

      markerRef.current = marker;
      mapInstanceRef.current = map;

      if (!allowUnmatchedLocation && initialLat && initialLng) {
        handleLocationUpdate(initialLat, initialLng);
      }
    } else {
      setTimeout(() => {
        mapInstanceRef.current?.invalidateSize();
      }, 150);
    }
  }, [isMapOpen]);

  // The map container is unmounted on close. Recreate it for store editing.
  useEffect(() => {
    if (allowUnmatchedLocation && !isMapOpen && mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
    }
  }, [allowUnmatchedLocation, isMapOpen]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // 1-Tap GPS Trigger
  const handleGetGps = async () => {
    setIsLocating(true);
    setGpsMessage(null);
    setBoundsError(null);

    try {
      const pos = await getCurrentGpsPosition(regions);

      // Dynamic Scope Check: Check if physically in an active hub governorate
      if (!allowUnmatchedLocation && !allowedHubIds.includes(pos.governorateId)) {
        setBoundsError(
          `موقعك الحالي يقع في «${pos.governorateName || 'محافظة غير متاحة'}». عذراً، التسجيل متاح حالياً للمحافظات النشطة ذات المركز المعتمد فقط.`
        );
        return;
      }

      setCurrentCoords(pos.coordinates);

      onLocationSelect({
        lat: Number(pos.coordinates.lat.toFixed(6)),
        lng: Number(pos.coordinates.lng.toFixed(6)),
        suggestedCityId: pos.cityId,
        suggestedCityName: pos.cityName,
        suggestedGovernorateId: pos.governorateId,
        suggestedGovernorateName: pos.governorateName,
      });

      if (mapInstanceRef.current) {
        mapInstanceRef.current.flyTo([pos.coordinates.lat, pos.coordinates.lng], 16, {
          duration: 1.2,
        });
        if (markerRef.current) {
          markerRef.current.setLatLng([pos.coordinates.lat, pos.coordinates.lng]);
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : undefined;
      setGpsMessage(msg || 'تعذر تحديد الموقع تلقائياً، يمكنك التحديد يدوياً من الخريطة.');
      setIsMapOpen(true);
    } finally {
      setIsLocating(false);
    }
  };

  const matchedCity = currentCoords
    ? matchNearestGazaCity(currentCoords.lat, currentCoords.lng, regions)
    : null;

  return (
    <div className="space-y-2 font-almarai">
      {/* 1. Header & Quick Actions (Concise & Lightweight) */}
      <div className="flex items-center justify-between flex-wrap gap-2.5">
        <div className="flex items-center gap-1.5">
          <label className="text-xs font-bold text-brand-dark m-0">
            موقع المحل (GPS) <span className="text-brand-primary">*</span>
          </label>
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-brand-surface text-brand-muted border border-brand-border/70">
            إلزامي
          </span>
        </div>

        {/* Action Buttons: 1-Tap GPS + Map Toggle */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleGetGps}
            disabled={isLocating}
            className="min-h-[44px] px-3 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white active:scale-[0.98] transition-all text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shadow-[var(--shadow-subtle)] border-0"
          >
            {isLocating ? (
              <span className="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" aria-hidden="true" />
            ) : (
              <IconCrosshair size={14} />
            )}
            <span>{isLocating ? 'جاري الالتقاط...' : 'التقاط موقعي'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsMapOpen((prev) => !prev)}
            className={`min-h-[44px] px-3 rounded-[var(--radius-btn)] border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              isMapOpen
                ? 'bg-[var(--brand-dark)] text-white border-[var(--brand-dark)]'
                : 'bg-[var(--brand-surface)] border-[var(--brand-border)] text-[var(--brand-dark)] hover:bg-[var(--brand-surface-alt)]'
            }`}
          >
            <IconMap size={14} />
            <span>{isMapOpen ? 'إغلاق الخريطة' : 'الخريطة'}</span>
          </button>
        </div>
      </div>

      {/* 2. Compact Status Feedback */}
      {currentCoords && !boundsError ? (
        <div className="flex items-center flex-wrap gap-2 py-2 px-3 rounded-[var(--radius-sm)] bg-[var(--brand-trust-soft)] border border-[var(--brand-trust-border)] text-[var(--brand-dark)] text-xs animate-in fade-in duration-200">
          <span className="w-4 h-4 rounded-full bg-[var(--brand-trust)] text-white flex items-center justify-center shrink-0">
            <IconCheck size={11} />
          </span>
          <span className="font-bold text-xs text-[var(--brand-dark)]">
            {allowUnmatchedLocation ? 'تم تحديد النقطة' : `تم التحديد: ${matchedCity?.cityName}`}
          </span>
          <span className="text-[11px] text-[var(--brand-muted)] tabular-nums ms-auto" dir="ltr">
            {currentCoords.lat.toFixed(4)}, {currentCoords.lng.toFixed(4)}
          </span>
        </div>
      ) : !boundsError ? (
        <div className="text-[11px] text-brand-muted py-0.5">
          اضغط «التقاط موقعي» أو حدد بالخريطة لتسجيل نقطة استلام الطرود.
        </div>
      ) : null}

      {/* 3. Out-of-Scope Warning (e.g., Khan Younis or outside Central Gaza) */}
      {boundsError && (
        <div role="alert" className="flex items-start gap-2 p-2.5 rounded-[var(--radius-sm)] bg-[var(--brand-warning-soft)] border border-[var(--brand-warning-border)] text-[var(--brand-warning)] text-xs animate-in fade-in duration-200">
          <IconAlertTriangle size={15} className="shrink-0 mt-0.5" />
          <span className="leading-relaxed font-bold">{boundsError}</span>
        </div>
      )}

      {/* 4. Collapsible Map Drawer */}
      {isMapOpen && (
        <div className="rounded-xl overflow-hidden border border-brand-border bg-brand-surface shadow-xs transition-all animate-in fade-in duration-200 mt-1">
          <div className="bg-white px-3 py-1.5 border-b border-brand-border flex items-center justify-between text-xs">
            <span className="text-[11px] text-brand-muted">
              اسحب الدبوس لتحديد مدخل المحل بدقة
            </span>
            <button
              type="button"
              onClick={() => setIsMapOpen(false)}
              className="min-h-[44px] px-2 rounded-[var(--radius-chip)] text-[var(--brand-muted)] hover:text-[var(--brand-dark)] hover:bg-[var(--brand-surface-alt)] text-xs font-bold cursor-pointer inline-flex items-center gap-1 transition-colors"
            >
              <IconX size={13} />
              <span>إغلاق</span>
            </button>
          </div>

          <div
            ref={mapContainerRef}
            style={{ height: '240px', width: '100%', zIndex: 1 }}
            className="cursor-crosshair"
          />
        </div>
      )}

      {/* GPS Error Message (if locating fails) */}
      {gpsMessage && (
        <p className="text-[11px] text-brand-muted font-medium m-0 flex items-center gap-1.5 pt-0.5">
          <span className="w-1.5 h-1.5 rounded-full bg-brand-primary/70 shrink-0" />
          <span>{gpsMessage}</span>
        </p>
      )}

      {error && (
        <p role="alert" className="text-[11px] text-[var(--brand-rose)] font-bold m-0 flex items-center gap-1.5 pt-0.5">
          <IconAlertTriangle size={13} className="shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
