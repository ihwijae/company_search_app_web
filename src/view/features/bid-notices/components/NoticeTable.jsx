import React from 'react';

import { INDUSTRY_LABELS, money, shortDate, regionLabel } from '../services/noticeFormat.js';

export default function NoticeTable({ items, onSelect, loading }) {
  return (
    <div className="bid-table-scroll" aria-busy={loading}>
      <table className="bid-table">
        <thead><tr>
          <th className="bid-title-cell">공사명 / 공고번호</th><th>종목</th>
          <th><span className="bid-base">기초금액</span><br /><span className="bid-estimate">추정가격</span></th>
          <th>발주처</th><th>참가지역 / 의무지역</th><th>등록 마감일</th><th>협정 마감일</th><th>투찰 마감일</th><th>개찰일</th><th>공고일</th><th>특이사항</th>
        </tr></thead>
        <tbody>{items.map((row) => (
          <tr key={row.id}>
            <td className="bid-title-cell">
              <div className="bid-notice-badges">
                {row.status && row.status !== '등록공고' && <span className={row.status.includes('취소') ? 'bid-badge bid-badge--canceled' : 'bid-badge'}>{row.status}</span>}
                {row.contractMethod?.includes('수의') && <span className="bid-badge bid-badge--private">수의</span>}
                {row.agreementDeadline && <span className="bid-badge">협정</span>}
              </div>
              <button className="bid-title-link" onClick={() => onSelect(row.id)}>{row.title}</button>
              <span className="bid-notice-number">[{row.number}-{row.order}]</span>
            </td>
            <td>{row.industries.map((id) => INDUSTRY_LABELS[id]).join(' · ')}</td>
            <td className="bid-money-cell"><span className="bid-base">{money(row.baseAmount)}</span><span className="bid-estimate">{money(row.estimatedPrice)}</span></td>
            <td className="bid-agency-cell">{row.agency}</td>
            <td title={`참가가능지역: ${row.regions.join(', ') || '확인 중'} / 공동도급 의무지역: ${(row.jointDutyRegions || []).join(', ') || (row.regionalJointDuty ? '확인 중' : '공고서 참고')} / ${regionLabel(row)}`}>{regionLabel(row)}</td>
            {[row.registrationDeadline, row.agreementDeadline, row.bidDeadline, row.openingAt].map((value, index) => <td key={index} className="bid-date-cell">{shortDate(value)}</td>)}
            <td className="bid-date-cell">{row.publishedAt.slice(5, 10).replace('-', '/')}</td>
            <td>{[row.contractMethod === '지명경쟁' && '지명경쟁', row.regionalJointDuty && '지역의무 공동도급', row.jointMethod?.includes('불허') && '공동수급 불허'].filter(Boolean).join(' · ')}</td>
          </tr>
        ))}</tbody>
      </table>
      {!items.length && <div className="bid-empty">{loading ? '공고를 불러오는 중입니다.' : '조건에 맞는 공고가 없습니다. 수집 상태와 검색 조건을 확인해 주세요.'}</div>}
    </div>
  );
}
