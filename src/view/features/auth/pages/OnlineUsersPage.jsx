import React from 'react';
import Sidebar from '../../../../components/Sidebar.jsx';
import useOnlineUsers from '../hooks/useOnlineUsers.js';
import AuthHistoryPanel from '../components/AuthHistoryPanel.jsx';
import './OnlineUsersPage.css';

const formatTime = (value) => new Date(value).toLocaleString('ko-KR');

export default function OnlineUsersPage() {
  const { users, updatedAt, loading, error, reload } = useOnlineUsers();
  return (
    <div className="app-shell">
      <Sidebar active="online-users" onSelect={(key) => { window.location.hash = `#/${key === 'agreements-sms' ? 'agreements' : key}`; }} />
      <div className="main">
        <div className="topbar" />
        <main className="stage online-users-stage">
          <section className="online-users-panel">
            <header className="online-users-heading">
              <div><p className="online-users-eyebrow">관리자</p><h1>현재 접속자</h1><p>웹앱을 열어 둔 사용자를 확인합니다. 같은 계정의 여러 탭·기기는 한 명으로 표시됩니다.</p></div>
              <button type="button" onClick={reload} disabled={loading}>{loading ? '확인 중…' : '새로고침'}</button>
            </header>
            <div className="online-users-summary" role="status">
              <strong>{error ? '접속 인원 확인 실패' : !updatedAt ? '접속 인원 확인 중' : `현재 ${users.length}명 접속 중`}</strong>
              <span>{updatedAt ? `마지막 갱신 ${formatTime(updatedAt)} · 15초마다 갱신` : ''}</span>
            </div>
            <p className="online-users-note">30초마다 접속을 확인하며, 2분간 응답이 없으면 목록에서 제외됩니다. 절전·백그라운드 탭은 접속 확인이 지연될 수 있습니다.</p>
            {error ? <p className="online-users-error" role="alert">{error} 새로고침으로 다시 확인해 주세요.</p> : (
              <div className="online-users-table-wrap">
                <table><thead><tr><th scope="col">이름</th><th scope="col">아이디</th><th scope="col">로그인 시간</th><th scope="col">마지막 접속 확인</th></tr></thead>
                  <tbody>{users.map((user) => <tr key={user.id}><td><span className="online-users-dot" aria-label="접속 중" />{user.name}</td><td>{user.id}</td><td>{formatTime(user.loginAt)}</td><td>{formatTime(user.lastSeenAt)}</td></tr>)}
                    {!loading && users.length === 0 && <tr><td colSpan={4}>현재 접속 중인 사용자가 없습니다.</td></tr>}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <AuthHistoryPanel />
        </main>
      </div>
    </div>
  );
}
