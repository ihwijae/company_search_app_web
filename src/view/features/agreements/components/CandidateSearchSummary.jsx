import React from 'react';
import { getRegionCompanyKey } from '../../../../shared/agreements/placement/regionImport.js';

export default function CandidateSearchSummary({ candidates, placedCompanyKeys, dutyRegions, loading, isPerformanceSearch }) {
  const placedCount = candidates.filter((candidate) => placedCompanyKeys.has(getRegionCompanyKey(candidate))).length;
  return (
    <div className="candidate-search__summary" aria-label="업체 검색 현황" aria-busy={loading}>
      <span className="candidate-search__stat">
        {isPerformanceSearch ? '검색된 실적사' : '검색된 지역사'}
        <strong>{loading ? '—' : candidates.length.toLocaleString()}<small>개</small></strong>
      </span>
      <span className="candidate-search__stat candidate-search__stat--placed" title="현재 검색 결과 중 협정보드에 배치된 업체 수">
        <i aria-hidden="true" />협정보드 배치
        <strong>{loading ? '—' : placedCount.toLocaleString()}<small>개</small></strong>
      </span>
      <span className="candidate-search__stat candidate-search__stat--regions">
        {isPerformanceSearch ? '제외 의무지역' : '의무지역'}
        <strong>{dutyRegions.length > 0 ? dutyRegions.join(' · ') : '지정 안 함'}</strong>
      </span>
    </div>
  );
}
