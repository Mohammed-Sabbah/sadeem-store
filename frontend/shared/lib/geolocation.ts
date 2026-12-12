/**
 * سَدِيم (Sadeem) — Native Geolocation & Zero-Cost Spatial Matcher
 * وحدة تحديد الموقع بالـ GPS والربط الذكي بمراكز مدن قطاع غزة
 */

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface LocationRegion {
  id: string;
  name: string;
  isActive?: boolean;
  center: Coordinates;
  cities: Array<{ id: string; name: string; center: Coordinates }>;
}

export interface MatchedLocation {
  governorateId: string;
  governorateName: string;
  cityId: string;
  cityName: string;
  coordinates: Coordinates;
  accuracyMeters: number;
  distanceToCenterKm: number;
  isInsideGaza: boolean;
}

// حدود قطاع غزة الجغرافية (Gaza Bounding Box) لمنع أخطاء التشويش والـ Spoofing
export const GAZA_BOUNDS = {
  latMin: 31.18,
  latMax: 31.62,
  lngMin: 34.15,
  lngMax: 34.60,
};

/**
 * حساب المسافة بالكيلومتر بمعادلة هافيرساين
 */
export function calculateHaversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  if (lat1 === lat2 && lon1 === lon2) return 0;

  const R = 6371; // نصف قطر الأرض بالكيلومتر
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

/**
 * التحقق من وجود الإحداثية داخل النطاق الجغرافي لقطاع غزة
 */
export function isInsideGaza(lat: number, lng: number): boolean {
  return (
    lat >= GAZA_BOUNDS.latMin &&
    lat <= GAZA_BOUNDS.latMax &&
    lng >= GAZA_BOUNDS.lngMin &&
    lng <= GAZA_BOUNDS.lngMax
  );
}

/**
 * مطابقة إحداثية الـ GPS مع أقرب مدينة ومحافظة في غزة
 */
export function matchNearestGazaCity(
  lat: number,
  lng: number,
  regions: LocationRegion[] = []
): {
  governorateId: string;
  governorateName: string;
  cityId: string;
  cityName: string;
  distanceKm: number;
} {
  let minDistance = Infinity;
  let matchedGovId = '';
  let matchedGovName = '';
  let matchedCityId = '';
  let matchedCityName = '';

  regions.forEach((gov) => {
    const governorateId = gov.id;
    if (!governorateId) return;
    gov.cities.forEach((city) => {
      const dist = calculateHaversineDistance(lat, lng, city.center.lat, city.center.lng);
      if (dist < minDistance) {
        minDistance = dist;
        matchedGovId = governorateId;
        matchedGovName = gov.name;
        matchedCityId = city.id;
        matchedCityName = city.name;
      }
    });
  });

  return {
    governorateId: matchedGovId,
    governorateName: matchedGovName,
    cityId: matchedCityId,
    cityName: matchedCityName,
    distanceKm: minDistance,
  };
}

/**
 * استخراج موقع الجهاز عبر المتصفح وفحصه ضد حراس الأمان
 */
export function getCurrentGpsPosition(
  regions: LocationRegion[] = []
): Promise<MatchedLocation> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      return reject(new Error('متصفحك لا يدعم خاصية تحديد الموقع الجغرافي (GPS)'));
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;

        // 1. فحص حدود غزة
        if (!isInsideGaza(latitude, longitude)) {
          return reject(
            new Error(
              'الإحداثيات الملتقطة خارج نطاق قطاع غزة (قد يكون هناك تشويش على الإشارة). يرجى اختيار مدينتك يدوياً.'
            )
          );
        }

        // 2. مطابقة أقرب مدينة
        const matched = matchNearestGazaCity(latitude, longitude, regions);

        resolve({
          governorateId: matched.governorateId,
          governorateName: matched.governorateName,
          cityId: matched.cityId,
          cityName: matched.cityName,
          coordinates: { lat: latitude, lng: longitude },
          accuracyMeters: Math.round(accuracy),
          distanceToCenterKm: matched.distanceKm,
          isInsideGaza: true,
        });
      },
      (err) => {
        let msg = 'تعذر الوصول إلى موقعك الحالي.';
        if (err.code === err.PERMISSION_DENIED) {
          msg = 'تم رفض إذن الوصول للموقع. يرجى اختيار محافظتك ومدينتك من القوائم أدناه.';
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          msg = 'إشارة الـ GPS غير متوفرة حالياً على جهازك.';
        } else if (err.code === err.TIMEOUT) {
          msg = 'استغرق التقاط الموقع وقتاً طويلاً. يرجى الاختيار يدوياً من القوائم.';
        }
        reject(new Error(msg));
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  });
}

/**
 * رابط خرائط جوجل المجاني للمندوب
 */
export function getGoogleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}


/**
 * تحويل الأرقام العربية/الفارسية إلى أرقام إنجليزية قياسية
 */
export function normalizePhoneDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .trim();
}

/**
 * مطابقة معرف أو اسم المحافظة والمدينة مع القيم الرسمية المعتمدة في الخادم
 */
export function resolveRegionAndCity(
  regionOrName?: string,
  cityOrName?: string,
  regions: LocationRegion[] = []
): {
  regionId: string;
  regionName: string;
  cityId: string;
  cityName: string;
  defaultCenter: Coordinates;
} {
  const allRegions = regions;
  const cleanRegion = (regionOrName || '').trim();
  const cleanCity = (cityOrName || '').trim();

  let matchedRegion = allRegions.find(
    (r) => r.id === cleanRegion || r.name === cleanRegion
  );

  if (!matchedRegion && cleanCity) {
    matchedRegion = allRegions.find((r) =>
      r.cities.some((c) => c.id === cleanCity || c.name === cleanCity)
    );
  }

  if (!matchedRegion) {
    matchedRegion = allRegions.find((region) => region.id === cleanRegion);
  }

  if (!matchedRegion) {
    return {
      regionId: cleanRegion,
      regionName: cleanRegion,
      cityId: cleanCity,
      cityName: cleanCity,
      defaultCenter: { lat: 0, lng: 0 },
    };
  }

  const matchedCity = matchedRegion.cities.find(
    (c) => c.id === cleanCity || c.name === cleanCity
  ) || matchedRegion.cities[0] || {
    id: matchedRegion.id,
    name: matchedRegion.name,
    center: matchedRegion.center,
  };

  return {
    regionId: matchedRegion.id,
    regionName: matchedRegion.name,
    cityId: matchedCity.id,
    cityName: matchedCity.name,
    defaultCenter: matchedCity.center,
  };
}
