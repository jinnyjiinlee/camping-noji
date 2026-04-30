export type Spot = {
  id: string;
  name: string;
  region: string;
  address: string;
  tags: string[];
  notes: string;
  lat?: number;
  lng?: number;
  updatedAt: number;
};

export type Companion = {
  id: string;
  name: string;
  location: string;
  lat?: number;
  lng?: number;
};

export const STORAGE_KEY = 'noji_camping_spots_v1';
export const COMP_KEY = 'noji_camping_companions_v1';
export const GEOCODE_CACHE_KEY = 'noji_geocode_cache_v1';

export const TAGS = [
  '무료', '유료', '화장실', '식수', '계곡', '바다', '산',
  '차박', '텐트', '조용', '뷰맛집', '장박', '진입주의',
];

export const REGIONS = [
  '강원', '경기', '인천', '충남', '충북', '대전·세종',
  '전남', '전북', '광주', '경남', '경북', '부산·울산·대구', '제주',
];

export const DEFAULT_COMPANIONS: Companion[] = [
  { id: 'c_jongbeom', name: '종범', location: '선릉역', lat: 37.5044, lng: 127.0489 },
  { id: 'c_jiin',     name: '지인', location: '선릉역', lat: 37.5044, lng: 127.0489 },
  { id: 'c_seoyoon',  name: '서윤', location: '독립문역', lat: 37.5728, lng: 126.9588 },
  { id: 'c_yujin',    name: '유진', location: '파주시청', lat: 37.7600, lng: 126.7800 },
  { id: 'c_jiyoung',  name: '지영', location: '태릉입구역', lat: 37.6178, lng: 127.0739 },
];

export const SAMPLE_SPOTS: Omit<Spot, 'id' | 'updatedAt'>[] = [
  { name: '인제 내린천 자갈밭', region: '강원', address: '강원특별자치도 인제군 기린면 진동리',
    lat: 38.0410, lng: 128.2920,
    tags: ['무료', '계곡', '차박', '뷰맛집'],
    notes: '내린천 일대 자갈밭 노지로 알려진 구간. 수위·낙석 주의. 도착 후 진입로/단속 여부 현지 확인 필수.' },
  { name: '정선 가리왕산 임도', region: '강원', address: '강원특별자치도 정선군 북평면 숙암리',
    lat: 37.4700, lng: 128.6050,
    tags: ['무료', '산', '조용', '진입주의'],
    notes: '임도형 노지. 4WD 권장. 산림청 출입제한 시기 있음 - 출발 전 산림청 공지 확인.' },
  { name: '서천 춘장대 해변 인근', region: '충남', address: '충청남도 서천군 서면 도둔리',
    lat: 36.0820, lng: 126.5310,
    tags: ['무료', '바다', '차박'],
    notes: '해변 주차 구역 일부 차박 가능 구간. 성수기 단속 잦음. 화장실은 공용 화장실 이용.' },
  { name: '평창 청옥산 육백마지기', region: '강원', address: '강원특별자치도 평창군 미탄면 회동리 산1-12',
    lat: 37.3580, lng: 128.4760,
    tags: ['유료', '산', '뷰맛집', '텐트'],
    notes: '고산 풍력단지 인근 야영 명소. 최근 운영 정책 변동 잦음 - 사전 문의 권장.' },
  { name: '양양 죽도해변 인근', region: '강원', address: '강원특별자치도 양양군 현남면 인구리',
    lat: 38.0140, lng: 128.7300,
    tags: ['바다', '차박', '조용'],
    notes: '서퍼 명소 근처 차박 구간. 새벽 조용함 양호. 쓰레기 반드시 회수.' },
  { name: '괴산 산막이 옛길 인근', region: '충북', address: '충청북도 괴산군 칠성면 외사리',
    lat: 36.7700, lng: 127.8600,
    tags: ['무료', '산', '계곡', '조용'],
    notes: '도로변 공터형 노지. 진입 좁음. 우천시 진입 비추천.' },
];

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function isCoordString(s: string) {
  return /^-?\d+\.\d+\s*,\s*-?\d+\.\d+$/.test(s.trim());
}

export function parseCoords(s: string): { lat: number; lng: number } | null {
  if (!isCoordString(s)) return null;
  const [lat, lng] = s.split(',').map(x => parseFloat(x.trim()));
  return { lat, lng };
}

export function spotCoords(s: Spot): { lat: number; lng: number } | null {
  if (s.lat != null && s.lng != null) return { lat: s.lat, lng: s.lng };
  return parseCoords(s.address);
}

export function companionCoords(c: Companion): { lat: number; lng: number } | null {
  if (c.lat != null && c.lng != null) return { lat: c.lat, lng: c.lng };
  return parseCoords(c.location);
}

export function midpoint(points: { lat: number; lng: number }[]): { lat: number; lng: number } | null {
  if (points.length === 0) return null;
  const lat = points.reduce((sum, p) => sum + p.lat, 0) / points.length;
  const lng = points.reduce((sum, p) => sum + p.lng, 0) / points.length;
  return { lat, lng };
}

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const toRad = (d: number) => d * Math.PI / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function spotMapLinks(s: Spot) {
  const q = encodeURIComponent(s.address);
  const c = spotCoords(s);
  if (c) {
    const { lat, lng } = c;
    return {
      naver: `https://map.naver.com/p/search/${encodeURIComponent(s.name)}?c=${lng},${lat},15,0,0,0,dh`,
      kakao: `https://map.kakao.com/link/map/${encodeURIComponent(s.name)},${lat},${lng}`,
      tmap:  `tmap://route?goalname=${encodeURIComponent(s.name)}&goalx=${lng}&goaly=${lat}`,
    };
  }
  return {
    naver: `https://map.naver.com/p/search/${encodeURIComponent(s.address)}`,
    kakao: `https://map.kakao.com/?q=${q}`,
    tmap:  `tmap://search?name=${q}`,
  };
}

type RoutePoint = { name: string; lat?: number; lng?: number; address?: string };

export function naverRouteLink(from: RoutePoint, to: RoutePoint) {
  if (from.lat != null && from.lng != null && to.lat != null && to.lng != null) {
    return `https://map.naver.com/p/directions/${from.lng},${from.lat},${encodeURIComponent(from.name)},,/${to.lng},${to.lat},${encodeURIComponent(to.name)},,/-/car`;
  }
  const f = encodeURIComponent(from.address || from.name);
  const t = encodeURIComponent(to.address || to.name);
  return `https://map.naver.com/p/directions?searchOption=${t}&from=${f}`;
}

export function kakaoRouteLink(from: RoutePoint, to: RoutePoint) {
  if (from.lat != null && from.lng != null && to.lat != null && to.lng != null) {
    return `https://map.kakao.com/?map_type=TYPE_MAP&from=${from.lng},${from.lat}&to=${to.lng},${to.lat}&from_label=${encodeURIComponent(from.name)}&to_label=${encodeURIComponent(to.name)}&map_attribute=TYPE_DIRECTION&target=car`;
  }
  return `https://map.kakao.com/?sName=${encodeURIComponent(from.address || from.name)}&eName=${encodeURIComponent(to.address || to.name)}`;
}

type GeocodeResult = { lat: number; lng: number } | null;
type GeocodeCache = Record<string, { result: GeocodeResult; ts: number }>;

let lastGeocodeAt = 0;

async function throttleGeocode() {
  const now = Date.now();
  const wait = Math.max(0, 1100 - (now - lastGeocodeAt));
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  lastGeocodeAt = Date.now();
}

function loadGeocodeCache(): GeocodeCache {
  if (typeof window === 'undefined') return {};
  try { return JSON.parse(localStorage.getItem(GEOCODE_CACHE_KEY) || '{}'); }
  catch { return {}; }
}

function saveGeocodeCache(cache: GeocodeCache) {
  localStorage.setItem(GEOCODE_CACHE_KEY, JSON.stringify(cache));
}

export async function geocode(query: string): Promise<GeocodeResult> {
  const direct = parseCoords(query);
  if (direct) return direct;

  const q = query.trim();
  if (!q) return null;

  const cache = loadGeocodeCache();
  if (cache[q]) return cache[q].result;

  await throttleGeocode();
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(q)}&countrycodes=kr&limit=1&accept-language=ko`;
    const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
    const data = await res.json();
    const result = data?.[0]
      ? { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) }
      : null;
    cache[q] = { result, ts: Date.now() };
    saveGeocodeCache(cache);
    return result;
  } catch {
    return null;
  }
}

export async function geocodeMany<T extends { id: string }>(
  items: T[],
  pick: (item: T) => string,
  apply: (item: T, coords: { lat: number; lng: number }) => void,
  shouldGeocode: (item: T) => boolean,
): Promise<number> {
  let updated = 0;
  for (const item of items) {
    if (!shouldGeocode(item)) continue;
    const c = await geocode(pick(item));
    if (c) {
      apply(item, c);
      updated++;
    }
  }
  return updated;
}
