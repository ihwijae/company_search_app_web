import React from 'react';
import useAuthHistory from '../hooks/useAuthHistory.js';

export default function AuthHistoryPanel() {
  const { events, total, pageSize, loading, error, query, search, changePage, reload } = useAuthHistory();
  const [userId, setUserId] = React.useState('');
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <section className="online-users-panel auth-history-panel" aria-labelledby="auth-history-title">
      <header className="online-users-heading">
        <div><p className="online-users-eyebrow">최근 30일</p><h2 id="auth-history-title">로그인·로그아웃 내역</h2><p>이름·아이디와 로그인·로그아웃 시각을 최신순으로 확인합니다.</p></div>
        <button type="button" onClick={reload} disabled={loading}>{loading ? '확인 중…' : '새로고침'}</button>
      </header>
      <p className="online-users-note">기능 적용 이후의 기록부터 저장됩니다. 로그아웃 버튼으로 종료한 경우만 로그아웃으로 기록되며, 브라우저 종료·접속 끊김·세션 만료의 종료 시각은 기록하지 않습니다. 기록은 30일 동안 보관하며 자동 삭제합니다.</p>
      <form className="auth-history-search" onSubmit={(event) => { event.preventDefault(); search(userId); }}>
        <label htmlFor="history-user-id">로그인 아이디</label>
        <input id="history-user-id" value={userId} maxLength={200} onChange={(event) => setUserId(event.target.value)} placeholder="전체 사용자" />
        <button type="submit" disabled={loading}>조회</button>
      </form>
      {error ? <p className="online-users-error" role="alert">{error}</p> : (
        <>
          <p className="online-users-note" role="status">{loading ? '내역 확인 중…' : `${query.userId ? `${query.userId} · ` : ''}총 ${total}건 · 30초마다 갱신`}</p>
          <div className="online-users-table-wrap" aria-busy={loading}>
            <table><thead><tr><th scope="col">시각</th><th scope="col">이름</th><th scope="col">아이디</th><th scope="col">구분</th></tr></thead>
              <tbody>{!loading && events.map((event) => <tr key={event.id}><td>{new Date(event.occurredAt).toLocaleString('ko-KR')}</td><td>{event.name}</td><td>{event.userId}</td><td><span className={`auth-history-type auth-history-type--${event.type}`}>{event.type === 'login' ? '로그인' : '로그아웃'}</span></td></tr>)}
                {!loading && events.length === 0 && <tr><td colSpan={4}>조회된 이용 내역이 없습니다.</td></tr>}
              </tbody>
            </table>
          </div>
          <nav className="auth-history-pagination" aria-label="이용 내역 페이지">
            <button type="button" disabled={loading || query.page <= 1} onClick={() => changePage(query.page - 1)}>이전</button>
            <span>{query.page} / {pages}</span>
            <button type="button" disabled={loading || query.page >= pages} onClick={() => changePage(query.page + 1)}>다음</button>
          </nav>
        </>
      )}
    </section>
  );
}
