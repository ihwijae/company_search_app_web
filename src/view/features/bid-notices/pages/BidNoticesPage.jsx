import React, { useState } from 'react';
import '../../../../styles.css';
import '../../../../fonts.css';
import Sidebar from '../../../../components/Sidebar.jsx';
import useBidNotices from '../hooks/useBidNotices.js';
import NoticeTable from '../components/NoticeTable.jsx';
import { INDUSTRY_LABELS } from '../services/noticeFormat.js';
import NoticeDetail from '../components/NoticeDetail.jsx';
import './BidNoticesPage.css';

const REGIONS = ['전국', '서울', '경기', '인천', '광주', '강원', '대전', '충남', '충북', '전남', '전북', '대구', '부산', '울산', '경북', '경남', '제주', '세종', '전남광주'];

function Chip({ selected, children, onClick }) {
  return <button type="button" className={`bid-chip${selected ? ' is-selected' : ''}`} aria-pressed={selected} onClick={onClick}>{children}</button>;
}

export default function BidNoticesPage() {
  const state = useBidNotices();
  const { filters, updateFilters, data, status, loading, error } = state;
  const [keyword, setKeyword] = useState('');
  const [selected, setSelected] = useState(null);
  const [amounts, setAmounts] = useState({ minAmount: '', maxAmount: '' });
  const [filtersVisible, setFiltersVisible] = useState(true);
  const syncText = status?.running
    ? status.progress || '공고 수집 중…'
    : status?.lastSuccessAt
      ? `최근 수집 ${new Date(status.lastSuccessAt).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })}`
      : '첫 수집 대기 중';
  const pages = Math.max(1, Math.ceil(data.totalCount / data.pageSize));
  return (
    <div className="app-shell bid-notices-app">
      <Sidebar active="bid-notices" onSelect={(key) => { window.location.hash = `#/${key === 'agreements-sms' ? 'agreements' : key}`; }} />
      <div className="main"><div className="title-drag" /><div className="topbar" />
        <main className="stage bid-notices-stage">
          {status?.paused ? <section><h1>입찰공고</h1><p role="status">입찰공고 기능을 일시 중지했습니다. 자동·수동 수집과 조회를 중단했으며, 기존 공고 DB는 보존되어 있습니다.</p></section> : <>
          <header className="bid-page-header">
            <div className="bid-heading"><h1>입찰공고</h1><span className="bid-source-label">나라장터 · 공사</span></div>
            <span className="bid-sync-status" role="status" title="30분마다 갱신 · 전 지역 수집">{syncText}</span>
            <div className="bid-header-actions"><button type="button" aria-expanded={filtersVisible} aria-controls="bid-notice-filters" onClick={() => setFiltersVisible((visible) => !visible)}>{filtersVisible ? '필터 접기' : '필터 펼치기'}</button><button type="button" onClick={state.reload} disabled={loading}>새로고침</button><button type="button" className="bid-primary" disabled={status?.running || state.requesting || !status?.configured} onClick={state.sync}>{status?.running ? '수집 중…' : '공고 수집'}</button></div>
          </header>
          {status && !status.configured && <p className="bid-error">나라장터 API 인증키가 설정되지 않았습니다. 서버 설정 후 다시 시작해 주세요.</p>}
          {(error || status?.error) && <p className="bid-error" role="alert">{error || status.error}{status?.lastSuccessAt ? ' 기존에 저장한 공고를 표시합니다.' : ''}</p>}
          <section id="bid-notice-filters" className="bid-filters" aria-label="공고 검색 조건" hidden={!filtersVisible}>
            <div className="bid-filter-row"><strong>업종</strong><div className="bid-chips"><Chip selected={!filters.industry} onClick={() => updateFilters({ industry: '' })}>전체업종</Chip>{Object.entries(INDUSTRY_LABELS).map(([id, label]) => <Chip key={id} selected={filters.industry === id} onClick={() => updateFilters({ industry: id })}>{label}</Chip>)}</div></div>
            <div className="bid-filter-row"><strong>지역</strong><div className="bid-chips"><Chip selected={!filters.region} onClick={() => updateFilters({ region: '' })}>전체지역</Chip>{REGIONS.map((region) => <Chip key={region} selected={filters.region === region} onClick={() => updateFilters({ region })}>{region}</Chip>)}</div></div>
            <div className="bid-condition-row">
              <label>공고일 <input type="date" value={filters.from} onChange={(event) => updateFilters({ from: event.target.value })} /></label><span>~</span><label><span className="bid-sr-only">공고 종료일</span><input type="date" value={filters.to} onChange={(event) => updateFilters({ to: event.target.value })} /></label>
              <details className="bid-amount-filter"><summary>추정가격{filters.minAmount || filters.maxAmount ? ' · 적용 중' : ''}</summary><form onSubmit={(event) => { event.preventDefault(); updateFilters(amounts); event.currentTarget.closest('details').open = false; }}>
                <label>최소 금액 (원)<input type="number" min="0" step="1" value={amounts.minAmount} onChange={(event) => setAmounts({ ...amounts, minAmount: event.target.value })} /></label>
                <label>최대 금액 (원)<input type="number" min="0" step="1" value={amounts.maxAmount} onChange={(event) => setAmounts({ ...amounts, maxAmount: event.target.value })} /></label><button type="submit">적용</button>
              </form></details>
              <label className="bid-open-only"><input type="checkbox" checked={filters.openOnly} onChange={(event) => updateFilters({ openOnly: event.target.checked })} /> 마감 전 공고만</label>
              <button type="button" className="bid-reset" onClick={() => { state.resetFilters(); setKeyword(''); setAmounts({ minAmount: '', maxAmount: '' }); }}>초기화</button>
              <form className="bid-search" role="search" onSubmit={(event) => { event.preventDefault(); updateFilters({ keyword }); }}><input aria-label="공고명, 공고번호, 발주처 검색" placeholder="공고명 · 공고번호 · 발주처" value={keyword} onChange={(event) => setKeyword(event.target.value)} /><button type="submit">검색</button></form>
            </div>
          </section>
          <div className="bid-list-heading"><strong>공고 <span>{data.totalCount.toLocaleString('ko-KR')}</span>건</strong><p title="지역 필터는 참가가능지역과 공동도급 의무지역을 함께 검색합니다.">{filtersVisible ? '최신순 · 참가·의무지역 포함' : `${INDUSTRY_LABELS[filters.industry] || '전체업종'} · ${filters.region || '전체지역'} · ${filters.from || '시작일 전체'} ~ ${filters.to || '종료일 전체'}${filters.openOnly ? ' · 마감 전' : ''}${filters.minAmount || filters.maxAmount ? ' · 금액 조건 적용' : ''}${filters.keyword ? ` · 검색: ${filters.keyword}` : ''}`}</p>{loading && <span role="status">불러오는 중…</span>}</div>
          <NoticeTable items={data.items} onSelect={setSelected} loading={loading} />
          <footer className="bid-pagination"><span>페이지당 {data.pageSize}건</span><div><button type="button" disabled={data.page <= 1 || loading} onClick={() => updateFilters({ page: data.page - 1 })}>이전</button><span>{data.page} / {pages}</span><button type="button" disabled={data.page >= pages || loading} onClick={() => updateFilters({ page: data.page + 1 })}>다음</button></div></footer>
          </>}
        </main>
      </div>
      {selected && !status?.paused && <NoticeDetail key={selected} id={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
