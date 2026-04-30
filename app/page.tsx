'use client';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Spot, Companion,
  STORAGE_KEY, COMP_KEY, TAGS, REGIONS,
  DEFAULT_COMPANIONS, SAMPLE_SPOTS,
  uid, geocode,
  spotCoords, companionCoords, distanceKm, midpoint,
  spotMapLinks, naverRouteLink, kakaoRouteLink,
} from './lib';

const MapView = dynamic(() => import('./MapView'), {
  ssr: false,
  loading: () => <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)' }}>지도 불러오는 중…</div>,
});

function loadJSON<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch { return null; }
}

export default function Page() {
  const [hydrated, setHydrated] = useState(false);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [companions, setCompanions] = useState<Companion[]>([]);

  const [view, setView] = useState<'list' | 'map'>('list');

  const [activeRegion, setActiveRegion] = useState('전체');
  const [activeTags, setActiveTags] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [openRoutesId, setOpenRoutesId] = useState<string | null>(null);

  const [spotModalOpen, setSpotModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Pick<Spot, 'name' | 'region' | 'address' | 'tags' | 'notes'>>({
    name: '', region: '', address: '', tags: [], notes: '',
  });

  const [compModalOpen, setCompModalOpen] = useState(false);
  const [newComp, setNewComp] = useState({ name: '', location: '' });

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [geocoding, setGeocoding] = useState(false);

  useEffect(() => {
    const s = loadJSON<Spot[]>(STORAGE_KEY);
    setSpots(s ?? []);
    const c = loadJSON<Companion[]>(COMP_KEY);
    if (c && c.length) setCompanions(c);
    else {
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
    setTimeout(() => setToastMsg(null), 1800);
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

  const compsWithCoords = useMemo(
    () => companions.map(c => ({ c, p: companionCoords(c) })).filter((x): x is { c: Companion; p: { lat: number; lng: number } } => !!x.p),
    [companions],
  );

  const recommended = useMemo(() => {
    if (compsWithCoords.length === 0) return [];
    const scored = filteredSpots
      .map(s => {
        const sc = spotCoords(s);
        if (!sc) return null;
        const avg = compsWithCoords.reduce((sum, x) => sum + distanceKm(x.p, sc), 0) / compsWithCoords.length;
        return { spot: s, score: avg };
      })
      .filter((x): x is { spot: Spot; score: number } => !!x)
      .sort((a, b) => a.score - b.score);
    return scored;
  }, [filteredSpots, compsWithCoords]);

  const recommendedIds = useMemo(() => recommended.slice(0, 3).map(r => r.spot.id), [recommended]);

  const missingCoords = useMemo(() => {
    const spotsMissing = spots.filter(s => !spotCoords(s) && s.address.trim()).length;
    const compsMissing = companions.filter(c => !companionCoords(c) && c.location.trim()).length;
    return { spotsMissing, compsMissing, total: spotsMissing + compsMissing };
  }, [spots, companions]);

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

  async function saveSpot() {
    const name = form.name.trim();
    const address = form.address.trim();
    if (!name || !address) { toast('이름과 주소는 필수'); return; }

    const existing = editingId ? spots.find(x => x.id === editingId) : null;
    let lat = existing?.lat;
    let lng = existing?.lng;
    if (!lat || !lng || (existing && existing.address !== address)) {
      try {
        const c = await geocode(address);
        if (c) { lat = c.lat; lng = c.lng; }
      } catch { /* ignore */ }
    }

    const data: Spot = {
      id: editingId ?? uid(),
      name, region: form.region, address,
      tags: form.tags, notes: form.notes.trim(),
      lat, lng,
      updatedAt: Date.now(),
    };
    setSpots(prev => editingId
      ? prev.map(x => x.id === editingId ? { ...x, ...data } : x)
      : [data, ...prev]);
    setSpotModalOpen(false);
    toast(editingId ? '저장됨' : (lat ? '추가됨 (좌표 자동 입력)' : '추가됨 (좌표 미확인)'));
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

  async function addCompanion() {
    const name = newComp.name.trim();
    const location = newComp.location.trim();
    if (!name || !location) { toast('이름과 출발지를 입력'); return; }
    let lat: number | undefined;
    let lng: number | undefined;
    try {
      const c = await geocode(location);
      if (c) { lat = c.lat; lng = c.lng; }
    } catch { /* ignore */ }
    setCompanions(prev => [...prev, { id: 'c_' + uid(), name, location, lat, lng }]);
    setNewComp({ name: '', location: '' });
    toast(lat ? '추가됨 (좌표 자동 입력)' : '추가됨 (좌표 미확인)');
  }

  function updateCompanion(id: string, field: 'name' | 'location', value: string) {
    setCompanions(prev => prev.map(c => {
      if (c.id !== id) return c;
      const next = { ...c, [field]: value };
      if (field === 'location') { next.lat = undefined; next.lng = undefined; }
      return next;
    }));
  }

  function removeCompanion(id: string) {
    if (!confirm('삭제할까요?')) return;
    setCompanions(prev => prev.filter(x => x.id !== id));
  }

  async function geocodeMissing() {
    setGeocoding(true);
    try {
      const newSpots = [...spots];
      for (let i = 0; i < newSpots.length; i++) {
        const s = newSpots[i];
        if (spotCoords(s) || !s.address.trim()) continue;
        const c = await geocode(s.address);
        if (c) newSpots[i] = { ...s, lat: c.lat, lng: c.lng };
      }
      setSpots(newSpots);

      const newComps = [...companions];
      for (let i = 0; i < newComps.length; i++) {
        const cp = newComps[i];
        if (companionCoords(cp) || !cp.location.trim()) continue;
        const c = await geocode(cp.location);
        if (c) newComps[i] = { ...cp, lat: c.lat, lng: c.lng };
      }
      setCompanions(newComps);
      toast('지오코딩 완료');
    } finally {
      setGeocoding(false);
    }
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
    return <header className="app"><h1 className="title">노지 캠핑 스팟</h1></header>;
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
        <div className="filter-row" style={{ marginTop: 4 }}>
          <div
            className={'chip' + (view === 'list' ? ' active' : '')}
            onClick={() => setView('list')}
          >📋 리스트</div>
          <div
            className={'chip' + (view === 'map' ? ' active' : '')}
            onClick={() => setView('map')}
          >🗺 지도</div>
          {missingCoords.total > 0 && (
            <div
              className="chip"
              style={{ borderColor: 'var(--warm)', color: 'var(--warm)' }}
              onClick={geocoding ? undefined : geocodeMissing}
            >
              {geocoding ? '지오코딩 중…' : `좌표 없음 ${missingCoords.total}개 ↻`}
            </div>
          )}
        </div>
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

      {view === 'map' ? (
        <main className="app" style={{ padding: 0 }}>
          <div style={{ height: 'calc(100vh - 360px)', minHeight: 360, position: 'relative' }}>
            <MapView spots={filteredSpots} companions={companions} recommendedSpotIds={recommendedIds} />
          </div>
          <div style={{ padding: '12px 16px 100px' }}>
            <h3 style={{ margin: '4px 0 8px', fontSize: 14, color: 'var(--muted)' }}>
              👑 동행자 평균 거리 가까운 순
            </h3>
            {recommended.length === 0 ? (
              <div className="empty"><p>좌표가 있는 스팟·동행자가 필요해요</p></div>
            ) : (
              recommended.slice(0, 5).map((r, i) => {
                const s = r.spot;
                const m = spotMapLinks(s);
                return (
                  <div key={s.id} className="card" style={i === 0 ? { borderColor: 'var(--accent)' } : undefined}>
                    <div className="card-head">
                      <div>
                        <div className="name">{i === 0 && '👑 '}{s.name}</div>
                        <div className="region">
                          {s.region || '지역 미지정'} · 동행자 평균 <strong>{r.score.toFixed(1)}km</strong>
                        </div>
                      </div>
                      <button className="btn ghost" style={{ flex: '0 0 auto', padding: '6px 10px' }} onClick={() => openEditSpot(s.id)}>편집</button>
                    </div>
                    <div className="addr">{s.address}</div>
                    <div className="actions">
                      <a className="btn primary" href={m.naver} target="_blank" rel="noopener noreferrer">네이버지도</a>
                      <a className="btn" href={m.kakao} target="_blank" rel="noopener noreferrer">카카오맵</a>
                      {companions.length > 0 && (
                        <button className="btn" onClick={() => { setView('list'); setOpenRoutesId(s.id); }}>
                          👥 길찾기 보기
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </main>
      ) : (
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
              const m = spotMapLinks(s);
              const showRoutes = openRoutesId === s.id;
              const sc = spotCoords(s);
              const isRec = recommendedIds.includes(s.id);
              return (
                <div key={s.id} className="card" style={isRec ? { borderColor: 'var(--accent)' } : undefined}>
                  <div className="card-head">
                    <div>
                      <div className="name">{recommendedIds[0] === s.id && '👑 '}{s.name}</div>
                      <div className="region">{s.region || '지역 미지정'}</div>
                    </div>
                    <button className="btn ghost" style={{ flex: '0 0 auto', padding: '6px 10px' }} onClick={() => openEditSpot(s.id)}>편집</button>
                  </div>
                  <div className="addr">{s.address}</div>
                  {s.tags.length > 0 && (
                    <div className="tags">
                      {s.tags.map(t => <span key={t} className="tag">#{t}</span>)}
                    </div>
                  )}
                  {s.notes && <div className="notes">{s.notes}</div>}
                  <div className="actions">
                    <a className="btn primary" href={m.naver} target="_blank" rel="noopener noreferrer">네이버지도</a>
                    <a className="btn" href={m.kakao} target="_blank" rel="noopener noreferrer">카카오맵</a>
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
                        const from = { name: p.name, address: p.location, lat: p.lat, lng: p.lng };
                        const to = { name: s.name, address: s.address, lat: sc?.lat, lng: sc?.lng };
                        const naver = naverRouteLink(from, to);
                        const kakao = kakaoRouteLink(from, to);
                        const dist = (p.lat != null && p.lng != null && sc)
                          ? distanceKm({ lat: p.lat, lng: p.lng }, sc).toFixed(0) + 'km'
                          : null;
                        return (
                          <div key={p.id} className="route-row">
                            <div className="route-info">
                              <span className="nm">{p.name}</span>
                              <span className="lc">
                                {p.location}
                                {dist && <span style={{ marginLeft: 6, color: 'var(--accent)' }}>· {dist}</span>}
                              </span>
                            </div>
                            <div className="route-btns">
                              <a className="n" href={naver} target="_blank" rel="noopener noreferrer">네이버</a>
                              <a className="k" href={kakao} target="_blank" rel="noopener noreferrer">카카오</a>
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
      )}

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
              <select value={form.region} onChange={e => setForm({ ...form, region: e.target.value })}>
                <option value="">선택</option>
                {REGIONS.map(r => <option key={r}>{r}</option>)}
              </select>
            </div>
            <div className="field">
              <label>주소 / 좌표 *</label>
              <input
                value={form.address}
                onChange={e => setForm({ ...form, address: e.target.value })}
                placeholder="도로명 주소 또는 위도,경도 (예: 37.504,127.049)"
              />
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>
                저장 시 자동 지오코딩 시도. 산속 주소는 "위도,경도" 직접 입력 권장.
              </div>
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
              <label>메모</label>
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
                    <input className="nm" value={p.name} onChange={e => updateCompanion(p.id, 'name', e.target.value)} />
                    <input className="lc" value={p.location} onChange={e => updateCompanion(p.id, 'location', e.target.value)} />
                  </div>
                  <button className="btn danger" onClick={() => removeCompanion(p.id)}>삭제</button>
                </div>
              ))}
            </div>
            <h2 style={{ fontSize: 14, marginTop: 14 }}>새 동행자 추가</h2>
            <div className="field">
              <label>이름</label>
              <input value={newComp.name} onChange={e => setNewComp({ ...newComp, name: e.target.value })} placeholder="예: 종범" />
            </div>
            <div className="field">
              <label>출발지 (역·지명·주소)</label>
              <input value={newComp.location} onChange={e => setNewComp({ ...newComp, location: e.target.value })} placeholder="예: 선릉역" />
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
