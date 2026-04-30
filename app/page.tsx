'use client';

import { useEffect, useMemo, useState } from 'react';

type Spot = {
  id: string;
  name: string;
  region: string;
  address: string;
  tags: string[];
  notes: string;
  updatedAt: number;
};

type Companion = {
  id: string;
  name: string;
  location: string;
};

const STORAGE_KEY = 'noji_camping_spots_v1';
const COMP_KEY = 'noji_camping_companions_v1';

const TAGS = [
  '무료', '유료', '화장실', '식수', '계곡', '바다', '산',
  '차박', '텐트', '조용', '뷰맛집', '장박', '진입주의',
];
const REGIONS = [
  '강원', '경기', '인천', '충남', '충북', '대전·세종',
  '전남', '전북', '광주', '경남', '경북', '부산·울산·대구', '제주',
];

const DEFAULT_COMPANIONS: Companion[] = [
  { id: 'c_jongbeom', name: '종범', location: '선릉역' },
  { id: 'c_jiin',     name: '지인', location: '선릉역' },
  { id: 'c_seoyoon',  name: '서윤', location: '독립문역' },
  { id: 'c_yujin',    name: '유진', location: '파주시' },
  { id: 'c_jiyoung',  name: '지영', location: '태릉입구역' },
];

const SAMPLE_SPOTS: Omit<Spot, 'id' | 'updatedAt'>[] = [
  { name: '인제 내린천 자갈밭', region: '강원', address: '강원특별자치도 인제군 기린면 진동리',
    tags: ['무료', '계곡', '차박', '뷰맛집'],
    notes: '내린천 일대 자갈밭 노지로 알려진 구간. 수위·낙석 주의. 도착 후 진입로/단속 여부 현지 확인 필수.' },
  { name: '정선 가리왕산 임도', region: '강원', address: '강원특별자치도 정선군 북평면 숙암리',
    tags: ['무료', '산', '조용', '진입주의'],
    notes: '임도형 노지. 4WD 권장. 산림청 출입제한 시기 있음 - 출발 전 산림청 공지 확인.' },
  { name: '서천 춘장대 해변 인근', region: '충남', address: '충청남도 서천군 서면 도둔리',
    tags: ['무료', '바다', '차박'],
    notes: '해변 주차 구역 일부 차박 가능 구간. 성수기 단속 잦음. 화장실은 공용 화장실 이용.' },
  { name: '평창 청옥산 육백마지기', region: '강원', address: '강원특별자치도 평창군 미탄면 회동리 산1-12',
    tags: ['유료', '산', '뷰맛집', '텐트'],
    notes: '고산 풍력단지 인근 야영 명소. 최근 운영 정책 변동 잦음 - 사전 문의 권장.' },
  { name: '양양 죽도해변 인근', region: '강원', address: '강원특별자치도 양양군 현남면 인구리',
    tags: ['바다', '차박', '조용'],
    notes: '서퍼 명소 근처 차박 구간. 새벽 조용함 양호. 쓰레기 반드시 회수.' },
  { name: '괴산 산막이 옛길 인근', region: '충북', address: '충청북도 괴산군 칠성면 외사리',
    tags: ['무료', '산', '계곡', '조용'],
    notes: '도로변 공터형 노지. 진입 좁음. 우천시 진입 비추천.' },
];

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function loadJSON<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch { return null; }
}

function isCoordString(s: string) {
  return /^-?\d+\.\d+\s*,\s*-?\d+\.\d+$/.test(s.trim());
}

function mapLinks(spot: Spot) {
  const q = encodeURIComponent(spot.address);
  if (isCoordString(spot.address)) {
    const [lat, lng] = spot.address.split(',').map(x => x.trim());
    return {
      kakao: `https://map.kakao.com/link/map/${encodeURIComponent(spot.name)},${lat},${lng}`,
      naver: `https://map.naver.com/v5/search/${encodeURIComponent(spot.name)}?c=${lng},${lat},15,0,0,0,dh`,
      tmap:  `tmap://route?goalname=${encodeURIComponent(spot.name)}&goalx=${lng}&goaly=${lat}`,
    };
  }
  return {
    kakao: `https://map.kakao.com/?q=${q}`,
    naver: `https://map.naver.com/v5/search/${q}`,
    tmap:  `tmap://search?name=${q}`,
  };
}

function routeLinks(from: string, to: string) {
  const f = encodeURIComponent(from);
  const t = encodeURIComponent(to);
  return {
    kakao: `https://map.kakao.com/?sName=${f}&eName=${t}`,
    naver: `https://map.naver.com/p/directions/-/-/-/transit?searchOption=${t}&from=${f}`,
  };
}

export default function Page() {
  const [hydrated, setHydrated] = useState(false);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [companions, setCompanions] = useState<Companion[]>([]);

  const [activeRegion, setActiveRegion] = useState('전체');
  const [activeTags, setActiveTags] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [openRoutesId, setOpenRoutesId] = useState<string | null>(null);

  const [spotModalOpen, setSpotModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<Spot, 'id' | 'updatedAt'>>({
    name: '', region: '', address: '', tags: [], notes: '',
  });

  const [compModalOpen, setCompModalOpen] = useState(false);
  const [newComp, setNewComp] = useState({ name: '', location: '' });

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    const s = loadJSON<Spot[]>(STORAGE_KEY);
    setSpots(s ?? []);
    const c = loadJSON<Companion[]>(COMP_KEY);
    if (c && c.length) {
      setCompanions(c);
    } else {
      setCompanions(DEFAULT_COMPANIONS);
      localStorage.setItem(COMP_KEY, JSON.stringify(DEFAULT_COMPANIONS));
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) localStorage.setItem(STORAGE_KEY, JSON.stringify(spots));
  }, [spots, hydrated]);

  useEffect(() => {
    if (hydrated) localStorage.setItem(COMP_KEY, JSON.stringify(companions));
  }, [companions, hydrated]);

  function toast(msg: string) {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 1500);
  }

  const filteredSpots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return spots.filter(s => {
      if (activeRegion !== '전체' && s.region !== activeRegion) return false;
      for (const t of activeTags) if (!s.tags.includes(t)) return false;
      if (q) {
        const hay = (s.name + ' ' + s.address + ' ' + s.notes + ' ' + s.tags.join(' ')).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [spots, activeRegion, activeTags, searchQuery]);

  function toggleTagFilter(t: string) {
    setActiveTags(prev => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t); else next.add(t);
      return next;
    });
  }

  function openAddSpot() {
    setEditingId(null);
    setForm({ name: '', region: '', address: '', tags: [], notes: '' });
    setSpotModalOpen(true);
  }

  function openEditSpot(id: string) {
    const s = spots.find(x => x.id === id);
    if (!s) return;
    setEditingId(id);
    setForm({ name: s.name, region: s.region, address: s.address, tags: [...s.tags], notes: s.notes });
    setSpotModalOpen(true);
  }

  function saveSpot() {
    const name = form.name.trim();
    const address = form.address.trim();
    if (!name || !address) { toast('이름과 주소는 필수'); return; }
    const data: Spot = {
      id: editingId ?? uid(),
      name,
      region: form.region,
      address,
      tags: form.tags,
      notes: form.notes.trim(),
      updatedAt: Date.now(),
    };
    setSpots(prev => {
      if (editingId) {
        return prev.map(x => x.id === editingId ? { ...x, ...data } : x);
      }
      return [data, ...prev];
    });
    setSpotModalOpen(false);
    toast(editingId ? '저장됨' : '추가됨');
  }

  function deleteSpot() {
    if (!editingId) return;
    if (!confirm('이 스팟을 삭제할까요?')) return;
    setSpots(prev => prev.filter(x => x.id !== editingId));
    setSpotModalOpen(false);
    toast('삭제됨');
  }

  function toggleFormTag(t: string) {
    setForm(prev => ({
      ...prev,
      tags: prev.tags.includes(t) ? prev.tags.filter(x => x !== t) : [...prev.tags, t],
    }));
  }

  function addCompanion() {
    const name = newComp.name.trim();
    const location = newComp.location.trim();
    if (!name || !location) { toast('이름과 출발지를 입력'); return; }
    setCompanions(prev => [...prev, { id: 'c_' + uid(), name, location }]);
    setNewComp({ name: '', location: '' });
    toast('추가됨');
  }

  function updateCompanion(id: string, field: 'name' | 'location', value: string) {
    setCompanions(prev => prev.map(c => c.id === id ? { ...c, [field]: value } : c));
  }

  function removeCompanion(id: string) {
    if (!confirm('삭제할까요?')) return;
    setCompanions(prev => prev.filter(x => x.id !== id));
  }

  function copyAddr(addr: string) {
    navigator.clipboard.writeText(addr).then(() => toast('주소 복사됨'));
  }

  function exportData() {
    const payload = { spots, companions, exportedAt: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `noji-camping-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function importData(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result as string);
        const incoming: Spot[] = Array.isArray(data) ? data : (data.spots ?? []);
        const incomingComp: Companion[] = Array.isArray(data) ? [] : (data.companions ?? []);
        setSpots(prev => {
          const ids = new Set(prev.map(s => s.id));
          let added = 0;
          const next = [...prev];
          incoming.forEach(s => { if (s.id && !ids.has(s.id)) { next.push(s); added++; } });
          toast(`${added}개 스팟 불러옴`);
          return next;
        });
        if (incomingComp.length) {
          setCompanions(prev => {
            const ids = new Set(prev.map(c => c.id));
            const next = [...prev];
            incomingComp.forEach(c => { if (c.id && !ids.has(c.id)) next.push(c); });
            return next;
          });
        }
      } catch {
        toast('JSON 형식이 아니에요');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function addSamples() {
    setSpots(prev => {
      const ids = new Set(prev.map(s => s.id));
      const next = [...prev];
      let added = 0;
      SAMPLE_SPOTS.forEach(s => {
        const id = 'sample_' + s.name.replace(/\s/g, '_');
        if (!ids.has(id)) { next.unshift({ ...s, id, updatedAt: Date.now() }); added++; }
      });
      toast(`샘플 ${added}개 추가 (현지 확인 필수)`);
      return next;
    });
  }

  if (!hydrated) {
    return (
      <header className="app">
        <h1 className="title">노지 캠핑 스팟</h1>
      </header>
    );
  }

  return (
    <>
      <header className="app">
        <h1 className="title">
          노지 캠핑 스팟
          <span className="count">({filteredSpots.length}/{spots.length})</span>
        </h1>
        <input
          className="search"
          placeholder="이름·주소·메모 검색"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
        />
        <div className="filter-row">
          {['전체', ...REGIONS].map(r => (
            <div
              key={r}
              className={'chip' + (r === activeRegion ? ' active' : '')}
              onClick={() => setActiveRegion(r)}
            >{r}</div>
          ))}
        </div>
        <div className="filter-row">
          {TAGS.map(t => (
            <div
              key={t}
              className={'chip' + (activeTags.has(t) ? ' active' : '')}
              onClick={() => toggleTagFilter(t)}
            >#{t}</div>
          ))}
        </div>
        <div className="companion-bar">
          <div className="label">👥 동행 {companions.length}명</div>
          {companions.map(p => (
            <div key={p.id} className="companion-chip" onClick={() => setCompModalOpen(true)}>
              <span className="dot" />
              <span>{p.name}</span>
              <span className="loc">{p.location}</span>
            </div>
          ))}
          <div className="companion-chip add" onClick={() => setCompModalOpen(true)}>+ 관리</div>
        </div>
        <div className="menu-bar">
          <button className="btn ghost" onClick={exportData}>내보내기</button>
          <label className="btn ghost" style={{ display: 'inline-block' }}>
            불러오기
            <input type="file" accept="application/json" onChange={importData} hidden />
          </label>
          <button className="btn ghost" onClick={addSamples}>샘플 추가</button>
        </div>
      </header>

      <main className="app">
        {filteredSpots.length === 0 ? (
          <div className="empty">
            <p>{spots.length === 0 ? '등록된 스팟이 없어요' : '조건에 맞는 스팟이 없어요'}</p>
            <p className="hint">
              {spots.length === 0
                ? '오른쪽 아래 + 버튼으로 추가하거나, 위에서 "샘플 추가"를 눌러 시작해보세요'
                : '필터를 조정해 보세요'}
            </p>
          </div>
        ) : (
          filteredSpots.map(s => {
            const m = mapLinks(s);
            const showRoutes = openRoutesId === s.id;
            return (
              <div key={s.id} className="card">
                <div className="card-head">
                  <div>
                    <div className="name">{s.name}</div>
                    <div className="region">{s.region || '지역 미지정'}</div>
                  </div>
                  <button
                    className="btn ghost"
                    style={{ flex: '0 0 auto', padding: '6px 10px' }}
                    onClick={() => openEditSpot(s.id)}
                  >편집</button>
                </div>
                <div className="addr">{s.address}</div>
                {s.tags.length > 0 && (
                  <div className="tags">
                    {s.tags.map(t => <span key={t} className="tag">#{t}</span>)}
                  </div>
                )}
                {s.notes && <div className="notes">{s.notes}</div>}
                <div className="actions">
                  <a className="btn primary" href={m.kakao} target="_blank" rel="noopener noreferrer">카카오맵</a>
                  <a className="btn" href={m.naver} target="_blank" rel="noopener noreferrer">네이버지도</a>
                  <a className="btn" href={m.tmap}>T맵</a>
                  {companions.length > 0 && (
                    <button className="btn" onClick={() => setOpenRoutesId(showRoutes ? null : s.id)}>
                      👥 길찾기
                    </button>
                  )}
                  <button className="btn ghost" onClick={() => copyAddr(s.address)}>주소 복사</button>
                </div>
                {companions.length > 0 && showRoutes && (
                  <div className="routes">
                    <h4>출발지별 길찾기</h4>
                    {companions.map(p => {
                      const r = routeLinks(p.location, s.address);
                      return (
                        <div key={p.id} className="route-row">
                          <div className="route-info">
                            <span className="nm">{p.name}</span>
                            <span className="lc">{p.location}</span>
                          </div>
                          <div className="route-btns">
                            <a className="k" href={r.kakao} target="_blank" rel="noopener noreferrer">카카오</a>
                            <a className="n" href={r.naver} target="_blank" rel="noopener noreferrer">네이버</a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </main>

      <button className="fab" onClick={openAddSpot} aria-label="스팟 추가">+</button>

      {spotModalOpen && (
        <div className="modal-bg" onClick={e => { if (e.target === e.currentTarget) setSpotModalOpen(false); }}>
          <div className="modal">
            <h2>{editingId ? '스팟 편집' : '스팟 추가'}</h2>
            <div className="field">
              <label>이름 *</label>
              <input
                value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
                placeholder="예: 가리왕산 임도 노지"
              />
            </div>
            <div className="field">
              <label>지역</label>
              <select
                value={form.region}
                onChange={e => setForm({ ...form, region: e.target.value })}
              >
                <option value="">선택</option>
                {REGIONS.map(r => <option key={r}>{r}</option>)}
              </select>
            </div>
            <div className="field">
              <label>주소 / 좌표 *</label>
              <input
                value={form.address}
                onChange={e => setForm({ ...form, address: e.target.value })}
                placeholder="도로명 주소 또는 위도,경도"
              />
            </div>
            <div className="field">
              <label>특징 (탭하여 선택)</label>
              <div className="checks">
                {TAGS.map(t => (
                  <div
                    key={t}
                    className={'check' + (form.tags.includes(t) ? ' on' : '')}
                    onClick={() => toggleFormTag(t)}
                  >{t}</div>
                ))}
              </div>
            </div>
            <div className="field">
              <label>메모 (주차·물·진입로 상태·주의사항)</label>
              <textarea
                value={form.notes}
                onChange={e => setForm({ ...form, notes: e.target.value })}
                placeholder="예: 좁은 비포장. 화장실 없음. 지자체 단속 가끔 있음."
              />
            </div>
            <div className="modal-actions">
              {editingId && <button className="btn danger" onClick={deleteSpot}>삭제</button>}
              <button className="btn ghost" onClick={() => setSpotModalOpen(false)}>취소</button>
              <button className="btn primary" onClick={saveSpot}>저장</button>
            </div>
          </div>
        </div>
      )}

      {compModalOpen && (
        <div className="modal-bg" onClick={e => { if (e.target === e.currentTarget) setCompModalOpen(false); }}>
          <div className="modal">
            <h2>동행자 관리</h2>
            <div className="companion-list">
              {companions.length === 0 && (
                <div style={{ color: 'var(--muted)', fontSize: 13, textAlign: 'center', padding: 14 }}>
                  동행자가 없어요
                </div>
              )}
              {companions.map(p => (
                <div key={p.id} className="companion-item">
                  <div className="info">
                    <input
                      className="nm"
                      value={p.name}
                      onChange={e => updateCompanion(p.id, 'name', e.target.value)}
                    />
                    <input
                      className="lc"
                      value={p.location}
                      onChange={e => updateCompanion(p.id, 'location', e.target.value)}
                    />
                  </div>
                  <button className="btn danger" onClick={() => removeCompanion(p.id)}>삭제</button>
                </div>
              ))}
            </div>
            <h2 style={{ fontSize: 14, marginTop: 14 }}>새 동행자 추가</h2>
            <div className="field">
              <label>이름</label>
              <input
                value={newComp.name}
                onChange={e => setNewComp({ ...newComp, name: e.target.value })}
                placeholder="예: 종범"
              />
            </div>
            <div className="field">
              <label>출발지 (역·지명·주소)</label>
              <input
                value={newComp.location}
                onChange={e => setNewComp({ ...newComp, location: e.target.value })}
                placeholder="예: 선릉역"
              />
            </div>
            <div className="modal-actions">
              <button className="btn ghost" onClick={() => setCompModalOpen(false)}>닫기</button>
              <button className="btn primary" onClick={addCompanion}>추가</button>
            </div>
          </div>
        </div>
      )}

      {toastMsg && <div className="toast show">{toastMsg}</div>}
    </>
  );
}
