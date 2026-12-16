import React from 'react';
import authClient from '../../../../shared/authClient.js';
import './LoginPage.css';

export default function LoginPage({ onLoginSuccess = null, checking = false }) {
  const [id, setId] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [passwordVisible, setPasswordVisible] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (loading) return;
    const trimmedId = String(id || '').trim();
    if (!trimmedId || !password) {
      setError('아이디와 비밀번호를 입력해 주세요.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const result = await authClient.login({ id: trimmedId, password });
      if (typeof onLoginSuccess === 'function') {
        onLoginSuccess(result);
      }
    } catch (submitError) {
      setError(submitError?.message || '로그인에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <div className="login-layout">
        <div className="login-brand-panel">
          <div className="login-brand">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} width="44" height="44" alt="" />
            <span>협정보조</span>
          </div>
        </div>
        <section className="login-panel" aria-labelledby="login-heading" aria-busy={checking || loading}>
          <div className="login-panel__content">
            <h1 id="login-heading">로그인</h1>
            {checking ? (
              <p className="login-panel__checking" role="status">세션 확인 중…</p>
            ) : (
              <form className="login-form" onSubmit={handleSubmit}>
                <div className="login-form__field">
                  <label htmlFor="login-username">아이디</label>
                  <input
                    id="login-username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={id}
                    onChange={(event) => setId(event.target.value)}
                    disabled={loading}
                  />
                </div>
                <div className="login-form__field">
                  <label htmlFor="login-password">비밀번호</label>
                  <div className="login-form__password">
                    <input
                      id="login-password"
                      name="password"
                      type={passwordVisible ? 'text' : 'password'}
                      autoComplete="current-password"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      disabled={loading}
                    />
                    <button
                      type="button"
                      className="login-form__visibility"
                      aria-controls="login-password"
                      aria-pressed={passwordVisible}
                      aria-label="비밀번호 표시"
                      onClick={() => setPasswordVisible((visible) => !visible)}
                    >{passwordVisible ? '숨기기' : '보기'}</button>
                  </div>
                </div>
                {error && <p className="login-form__error" role="alert">{error}</p>}
                <button type="submit" className="login-form__submit" disabled={loading}>
                  {loading ? '로그인 중…' : '로그인'}
                </button>
              </form>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
