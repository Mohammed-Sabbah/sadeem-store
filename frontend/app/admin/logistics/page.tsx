'use client';

import React, { useState, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { adminService } from '@/features/admin/services/admin.service';
import {
  ADMIN_QUERY_KEYS,
  useAdminHubsQuery,
  useAdminRegionsQuery,
} from '@/features/admin/queries/useAdminQueries';
import type {
  AdminHubItem,
  AdminRegionCity,
  AdminRegionItem,
} from '@/features/admin/types/admin.types';

const LeafletCoordinatePicker = dynamic(
  () => import('@/features/admin/components/LeafletCoordinatePicker'),
  { ssr: false, loading: () => <div className="h-48 rounded-xl bg-brand-surface animate-pulse" /> }
);

const ALLOWED_GAZA_REGIONS = [
  { id: 'north', name: 'شمال غزة' },
  { id: 'gaza', name: 'مدينة غزة' },
  { id: 'central', name: 'المحافظة الوسطى' },
  { id: 'khan_younis', name: 'خان يونس' },
  { id: 'rafah', name: 'رفح' },
];

export default function AdminLogisticsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<'hubs' | 'regions'>('hubs');
  const {
    data: hubs = [],
    isLoading: isLoadingHubs,
    isError: isHubsError,
    refetch: refetchHubs,
  } = useAdminHubsQuery();
  const {
    data: regions = [],
    isLoading: isLoadingRegions,
    isError: isRegionsError,
    refetch: refetchRegions,
  } = useAdminRegionsQuery();

  // Hub modal state
  const [isHubModalOpen, setIsHubModalOpen] = useState(false);
  const [editingHub, setEditingHub] = useState<AdminHubItem | null>(null);
  const [hubName, setHubName] = useState('');
  const [hubRegion, setHubRegion] = useState('');
  const [hubCity, setHubCity] = useState('');
  const [hubAddress, setHubAddress] = useState('');
  const [hubLat, setHubLat] = useState('31.4189');
  const [hubLng, setHubLng] = useState('34.3514');

  // Region/City modal state
  const [isRegionModalOpen, setIsRegionModalOpen] = useState(false);
  const [newRegionId, setNewRegionId] = useState('central');
  const [newRegionName, setNewRegionName] = useState('المحافظة الوسطى');
  const [newRegionLat, setNewRegionLat] = useState('31.4189');
  const [newRegionLng, setNewRegionLng] = useState('34.3514');

  const [cityTargetRegion, setCityTargetRegion] = useState<AdminRegionItem | null>(null);
  const [newCityId, setNewCityId] = useState('');
  const [newCityName, setNewCityName] = useState('');
  const [newCityLat, setNewCityLat] = useState('31.4189');
  const [newCityLng, setNewCityLng] = useState('34.3514');

  const [centerTarget, setCenterTarget] = useState<{
    kind: 'region' | 'city';
    regionId: string;
    cityId?: string;
    label: string;
    lat: number;
    lng: number;
  } | null>(null);

  const selectedRegionCities = useMemo(() => {
    const found = regions.find((r: AdminRegionItem) => r.id === hubRegion);
    return Array.isArray(found?.cities) ? found.cities : [];
  }, [regions, hubRegion]);

  const saveHubMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: hubName.trim(),
        address: {
          region: hubRegion,
          city: hubCity,
          detailedAddress: hubAddress.trim(),
          coordinates: {
            lat: Number(hubLat),
            lng: Number(hubLng),
          },
        },
      };
      return editingHub
        ? adminService.updateHub(editingHub._id, payload)
        : adminService.createHub(payload);
    },
    onSuccess: (res) => {
      if (res.success) {
        toast.success(editingHub ? 'تم تحديث المركز بنجاح' : 'تم إنشاء المركز بنجاح');
        setIsHubModalOpen(false);
        setEditingHub(null);
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.hubs });
      } else {
        toast.error(res.message || 'تعذر حفظ بيانات المركز');
      }
    },
    onError: () => toast.error('حدث خطأ أثناء حفظ بيانات المركز'),
  });

  const toggleHubMutation = useMutation({
    mutationFn: (hubId: string) => adminService.toggleHubStatus(hubId),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم تحديث حالة المركز');
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.hubs });
      } else {
        toast.error(res.message || 'تعذر تغيير حالة المركز');
      }
    },
    onError: () => toast.error('حدث خطأ أثناء تغيير حالة المركز'),
  });

  const createRegionMutation = useMutation({
    mutationFn: () =>
      adminService.createRegion({
        id: newRegionId.trim().toLowerCase(),
        name: newRegionName.trim(),
        center: { lat: Number(newRegionLat), lng: Number(newRegionLng) },
      }),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تمت إضافة المنطقة بنجاح');
        setIsRegionModalOpen(false);
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.regions });
      } else {
        toast.error(res.message || 'تعذر إنشاء المنطقة');
      }
    },
    onError: () => toast.error('حدث خطأ أثناء إنشاء المنطقة'),
  });

  const toggleRegionStatusMutation = useMutation({
    mutationFn: ({ regionId, isActive }: { regionId: string; isActive: boolean }) =>
      adminService.updateRegionStatus(regionId, isActive),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم تحديث حالة المنطقة');
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.regions });
      } else {
        toast.error(res.message || 'تعذر تحديث حالة المنطقة');
      }
    },
    onError: () => toast.error('حدث خطأ أثناء تحديث حالة المنطقة'),
  });

  const addCityMutation = useMutation({
    mutationFn: () => {
      if (!cityTargetRegion) throw new Error('No region selected');
      return adminService.addRegionCity(cityTargetRegion.id, {
        id: newCityId.trim().toLowerCase(),
        name: newCityName.trim(),
        center: { lat: Number(newCityLat), lng: Number(newCityLng) },
      });
    },
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تمت إضافة المدينة بنجاح');
        setCityTargetRegion(null);
        setNewCityId('');
        setNewCityName('');
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.regions });
      } else {
        toast.error(res.message || 'تعذر إضافة المدينة');
      }
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'حدث خطأ أثناء إضافة المدينة'),
  });

  const updateCenterMutation = useMutation({
    mutationFn: () => {
      if (!centerTarget) throw new Error('No target');
      const coords = { lat: centerTarget.lat, lng: centerTarget.lng };
      return centerTarget.kind === 'region'
        ? adminService.updateRegionCenter(centerTarget.regionId, coords)
        : adminService.updateCityCenter(centerTarget.regionId, centerTarget.cityId!, coords);
    },
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم تحديث الإحداثيات بنجاح');
        setCenterTarget(null);
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.regions });
      } else {
        toast.error(res.message || 'تعذر تحديث الإحداثيات');
      }
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'حدث خطأ أثناء تحديث الإحداثيات'),
  });

  const openCreateHub = () => {
    const firstRegion = regions[0];
    setEditingHub(null);
    setHubName('');
    setHubRegion(firstRegion?.id || 'central');
    setHubCity(firstRegion?.cities?.[0]?.id || '');
    setHubAddress('');
    setHubLat(String(firstRegion?.center?.lat ?? 31.4189));
    setHubLng(String(firstRegion?.center?.lng ?? 34.3514));
    setIsHubModalOpen(true);
  };

  const openEditHub = (hub: AdminHubItem) => {
    setEditingHub(hub);
    setHubName(hub.name || '');
    setHubRegion(hub.address?.region || '');
    setHubCity(hub.address?.city || '');
    setHubAddress(hub.address?.detailedAddress || '');
    setHubLat(String(hub.address?.coordinates?.lat ?? 31.4189));
    setHubLng(String(hub.address?.coordinates?.lng ?? 34.3514));
    setIsHubModalOpen(true);
  };

  if (isLoadingHubs || isLoadingRegions) {
    return <BrandLoader label="جارٍ تحميل المناطق ومراكز التجميع..." />;
  }

  if (isHubsError || isRegionsError) {
    return (
      <div className="bg-brand-card rounded-2xl border border-rose-200 p-8 text-center space-y-3 font-almarai">
        <p className="m-0 text-sm font-bold text-rose-700">
          تعذر تحميل بيانات المناطق ومراكز التجميع من الخادم.
        </p>
        <button
          type="button"
          onClick={() => {
            void refetchHubs();
            void refetchRegions();
          }}
          className="h-9 px-4 rounded-xl bg-brand-primary text-white text-xs font-bold hover:bg-brand-primary-hover cursor-pointer"
        >
          إعادة المحاولة
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 font-almarai text-right">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-brand-dark">المناطق ومراكز التجميع</h1>
          <p className="text-xs text-brand-muted mt-1">
            إدارة مراكز التجميع (Hubs) ونطاقات التغطية الجغرافية للمناطق والمدن.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('hubs')}
            className={`h-9 px-4 rounded-xl text-xs font-black transition-colors cursor-pointer ${
              activeTab === 'hubs'
                ? 'bg-brand-primary text-white'
                : 'bg-brand-card border border-brand-border text-brand-dark'
            }`}
          >
            مراكز التجميع ({hubs.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('regions')}
            className={`h-9 px-4 rounded-xl text-xs font-black transition-colors cursor-pointer ${
              activeTab === 'regions'
                ? 'bg-brand-primary text-white'
                : 'bg-brand-card border border-brand-border text-brand-dark'
            }`}
          >
            المناطق والمدن ({regions.length})
          </button>
        </div>
      </div>

      {/* Tab 1: Hubs */}
      {activeTab === 'hubs' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openCreateHub}
              className="h-10 px-4 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black transition-colors cursor-pointer"
            >
              + إضافة مركز تجميع
            </button>
          </div>

          {hubs.length === 0 ? (
            <div className="bg-brand-card rounded-2xl border border-brand-border p-10 text-center text-xs text-brand-muted">
              لا توجد مراكز تجميع مسجلة حالياً.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {hubs.map((hub: AdminHubItem) => (
                <div key={hub._id} className="bg-brand-card rounded-2xl border border-brand-border p-5 shadow-2xs space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black text-brand-dark">{hub.name}</h3>
                      <p className="text-xs text-brand-muted mt-0.5">
                        {hub.address?.region} / {hub.address?.city} — {hub.address?.detailedAddress}
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded-md border ${
                        hub.isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-stone-100 text-stone-600 border-stone-200'
                      }`}
                    >
                      {hub.isActive ? 'نشط' : 'معطل'}
                    </span>
                  </div>

                  <div className="text-[11px] text-brand-muted tabular-nums">
                    الإحداثيات: {hub.address?.coordinates?.lat}, {hub.address?.coordinates?.lng}
                  </div>

                  <div className="pt-2 border-t border-brand-border/60 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditHub(hub)}
                      className="h-8 px-3 rounded-lg border border-brand-border text-xs font-bold text-brand-dark hover:bg-brand-surface cursor-pointer"
                    >
                      تعديل
                    </button>
                    <button
                      type="button"
                      disabled={toggleHubMutation.isPending}
                      onClick={() => toggleHubMutation.mutate(hub._id)}
                      className="h-8 px-3 rounded-lg border border-brand-border text-xs font-bold text-brand-dark hover:bg-brand-surface cursor-pointer"
                    >
                      {hub.isActive ? 'تعطيل' : 'تفعيل'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Regions */}
      {activeTab === 'regions' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setIsRegionModalOpen(true)}
              className="h-10 px-4 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black transition-colors cursor-pointer"
            >
              + إضافة منطقة
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {regions.map((region: AdminRegionItem) => (
              <div key={region.id} className="bg-brand-card rounded-2xl border border-brand-border p-5 shadow-2xs space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-brand-dark">
                      {region.name} <span className="text-xs font-mono text-brand-muted">({region.id})</span>
                    </h3>
                    <p className="text-[11px] text-brand-muted mt-0.5 tabular-nums flex items-center gap-2">
                      <span>المركز: {region.center?.lat}, {region.center?.lng}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setCenterTarget({
                            kind: 'region',
                            regionId: region.id,
                            label: region.name,
                            lat: Number(region.center?.lat ?? 31.428),
                            lng: Number(region.center?.lng ?? 34.375),
                          })
                        }
                        className="text-brand-primary font-bold hover:underline cursor-pointer"
                      >
                        تعديل على الخريطة
                      </button>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      toggleRegionStatusMutation.mutate({
                        regionId: region.id,
                        isActive: !region.isActive,
                      })
                    }
                    className={`text-[10px] font-black px-2.5 py-1 rounded-md border cursor-pointer ${
                      region.isActive
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-stone-100 text-stone-600 border-stone-200'
                    }`}
                  >
                    {region.isActive ? 'مفعّلة (انقر للتعطيل)' : 'معطّلة (انقر للتفعيل)'}
                  </button>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-brand-border/60">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-brand-dark">المدن ({region.cities?.length || 0})</span>
                    <button
                      type="button"
                      onClick={() => setCityTargetRegion(region)}
                      className="text-xs font-black text-brand-primary hover:underline cursor-pointer"
                    >
                      + إضافة مدينة
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(region.cities || []).map((c: AdminRegionCity) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          setCenterTarget({
                            kind: 'city',
                            regionId: region.id,
                            cityId: c.id,
                            label: `${region.name} — ${c.name}`,
                            lat: Number(c.center?.lat ?? region.center?.lat ?? 31.428),
                            lng: Number(c.center?.lng ?? region.center?.lng ?? 34.375),
                          })
                        }
                        title="انقر لتعديل إحداثيات المدينة على الخريطة"
                        className="text-[11px] px-2.5 py-1 rounded-lg bg-brand-surface border border-brand-border hover:border-brand-primary text-brand-dark cursor-pointer"
                      >
                        {c.name} ({c.id}) ✎
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Hub Create/Edit Modal */}
      {isHubModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-brand-card rounded-2xl max-w-md w-full p-6 space-y-4 border border-brand-border shadow-2xl">
            <h3 className="text-sm font-black text-brand-dark">
              {editingHub ? 'تعديل مركز التجميع' : 'إضافة مركز تجميع جديد'}
            </h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">اسم المركز</label>
                <input
                  type="text"
                  value={hubName}
                  onChange={(e) => setHubName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-brand-border bg-brand-surface"
                />
              </div>
              <LeafletCoordinatePicker
                lat={Number(hubLat) || 31.4189}
                lng={Number(hubLng) || 34.3514}
                heightClass="h-44"
                onChange={({ lat, lng }) => {
                  setHubLat(String(lat));
                  setHubLng(String(lng));
                }}
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1">المنطقة</label>
                  <select
                    value={hubRegion}
                    onChange={(e) => {
                      const nextReg = e.target.value;
                      setHubRegion(nextReg);
                      const found = regions.find((r: AdminRegionItem) => r.id === nextReg);
                      setHubCity(found?.cities?.[0]?.id || '');
                    }}
                    className="w-full h-9 px-2 rounded-lg border border-brand-border bg-brand-surface"
                  >
                    {regions.map((r: AdminRegionItem) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">المدينة</label>
                  <select
                    value={hubCity}
                    onChange={(e) => setHubCity(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg border border-brand-border bg-brand-surface"
                  >
                    {selectedRegionCities.map((c: AdminRegionCity) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">العنوان التفصيلي</label>
                <input
                  type="text"
                  value={hubAddress}
                  onChange={(e) => setHubAddress(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-brand-border bg-brand-surface"
                />
              </div>
              <LeafletCoordinatePicker
                lat={Number(hubLat) || 31.4189}
                lng={Number(hubLng) || 34.3514}
                heightClass="h-44"
                onChange={({ lat, lng }) => {
                  setHubLat(String(lat));
                  setHubLng(String(lng));
                }}
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1">خط العرض (Lat)</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={hubLat}
                    onChange={(e) => setHubLat(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-brand-border bg-brand-surface tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">خط الطول (Lng)</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={hubLng}
                    onChange={(e) => setHubLng(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-brand-border bg-brand-surface tabular-nums"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsHubModalOpen(false)}
                className="h-9 px-4 rounded-xl border border-brand-border text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={saveHubMutation.isPending}
                onClick={() => saveHubMutation.mutate()}
                className="h-9 px-4 rounded-xl bg-brand-primary text-white text-xs font-black cursor-pointer"
              >
                {saveHubMutation.isPending ? 'جارٍ الحفظ...' : 'حفظ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Region Create Modal */}
      {isRegionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-brand-card rounded-2xl max-w-md w-full p-6 space-y-4 border border-brand-border shadow-2xl">
            <h3 className="text-sm font-black text-brand-dark">إضافة منطقة جديدة</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">اختر المنطقة المعتمدة</label>
                <select
                  value={newRegionId}
                  onChange={(e) => {
                    const found = ALLOWED_GAZA_REGIONS.find((r) => r.id === e.target.value);
                    setNewRegionId(e.target.value);
                    if (found) setNewRegionName(found.name);
                  }}
                  className="w-full h-9 px-2 rounded-lg border border-brand-border bg-brand-surface"
                >
                  {ALLOWED_GAZA_REGIONS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.id})
                    </option>
                  ))}
                </select>
              </div>
              <LeafletCoordinatePicker
                lat={Number(hubLat) || 31.4189}
                lng={Number(hubLng) || 34.3514}
                heightClass="h-44"
                onChange={({ lat, lng }) => {
                  setHubLat(String(lat));
                  setHubLng(String(lng));
                }}
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1">Lat</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={newRegionLat}
                    onChange={(e) => setNewRegionLat(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-brand-border bg-brand-surface tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Lng</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={newRegionLng}
                    onChange={(e) => setNewRegionLng(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-brand-border bg-brand-surface tabular-nums"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsRegionModalOpen(false)}
                className="h-9 px-4 rounded-xl border border-brand-border text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={createRegionMutation.isPending}
                onClick={() => createRegionMutation.mutate()}
                className="h-9 px-4 rounded-xl bg-brand-primary text-white text-xs font-black cursor-pointer"
              >
                {createRegionMutation.isPending ? 'جارٍ الإضافة...' : 'إضافة'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add City Modal */}
      {cityTargetRegion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-brand-card rounded-2xl max-w-md w-full p-6 space-y-4 border border-brand-border shadow-2xl">
            <h3 className="text-sm font-black text-brand-dark">
              إضافة مدينة إلى {cityTargetRegion.name}
            </h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">معرف المدينة (بالإنجليزية، مثال: deir_al_balah)</label>
                <input
                  type="text"
                  value={newCityId}
                  onChange={(e) => setNewCityId(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-brand-border bg-brand-surface"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">اسم المدينة بالعربية</label>
                <input
                  type="text"
                  value={newCityName}
                  onChange={(e) => setNewCityName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-brand-border bg-brand-surface"
                />
              </div>
              <LeafletCoordinatePicker
                lat={Number(hubLat) || 31.4189}
                lng={Number(hubLng) || 34.3514}
                heightClass="h-44"
                onChange={({ lat, lng }) => {
                  setHubLat(String(lat));
                  setHubLng(String(lng));
                }}
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1">Lat</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={newCityLat}
                    onChange={(e) => setNewCityLat(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-brand-border bg-brand-surface tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Lng</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={newCityLng}
                    onChange={(e) => setNewCityLng(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-brand-border bg-brand-surface tabular-nums"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCityTargetRegion(null)}
                className="h-9 px-4 rounded-xl border border-brand-border text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={addCityMutation.isPending}
                onClick={() => addCityMutation.mutate()}
                className="h-9 px-4 rounded-xl bg-brand-primary text-white text-xs font-black cursor-pointer"
              >
                {addCityMutation.isPending ? 'جارٍ الإضافة...' : 'إضافة'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Update Region / City Center Map Modal */}
      {centerTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-brand-card rounded-2xl max-w-lg w-full p-6 space-y-4 border border-brand-border shadow-2xl">
            <h3 className="text-sm font-black text-brand-dark">
              تعديل إحداثيات: {centerTarget.label}
            </h3>
            <LeafletCoordinatePicker
              lat={centerTarget.lat}
              lng={centerTarget.lng}
              heightClass="h-64"
              onChange={({ lat, lng }) =>
                setCenterTarget((prev) => (prev ? { ...prev, lat, lng } : null))
              }
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCenterTarget(null)}
                className="h-9 px-4 rounded-xl border border-brand-border text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={updateCenterMutation.isPending}
                onClick={() => updateCenterMutation.mutate()}
                className="h-9 px-4 rounded-xl bg-brand-primary text-white text-xs font-black cursor-pointer"
              >
                {updateCenterMutation.isPending ? 'جارٍ الحفظ...' : 'حفظ الإحداثيات'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
