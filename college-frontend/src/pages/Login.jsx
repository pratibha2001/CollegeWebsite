import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { OTP_PURPOSE, otpBody } from '../config.js';
import { Alert, Field, useAction } from '../components/ui.jsx';
import Logo from '../site/Logo.jsx';
import { Photo } from '../site/parts.jsx';
import { SITE } from '../site/content.js';

export default function Login({ onLogin }) {
  const [contact, setContact] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const { busy, error, ok, run, setOk } = useAction();
  const navigate = useNavigate();
  const from = useLocation().state?.from;
  const target = !from || from === '/login' || from === '/' ? '/portal' : from;
  const applying = target.startsWith('/applications');

  const requestOtp = (e) => {
    e.preventDefault();
    run(async () => {
      await api('/auth/otp/request', { method: 'POST', body: otpBody(contact) });
      setSent(true);
    }, 'Code sent. In development it is printed in the backend console.');
  };

  const verifyOtp = (e) => {
    e.preventDefault();
    run(async () => {
      const { token, user } = await api('/auth/otp/verify', {
        method: 'POST',
        body: { ...otpBody(contact), purpose: OTP_PURPOSE, code: code.trim() },
      });
      onLogin(token, user);
      navigate(target, { replace: true });
    });
  };

  return (
    <div className="auth">
      <Photo name="login" className="auth-side" tone="hero">
        <div className="hero-shade" />
        <Logo />
        <div>
          <h2 className="display light">One sign-in for your <em>whole journey.</em></h2>
          <p>Apply, track your application, see your timetable and results, and stay in touch as alumni, all in the {SITE.name} portal.</p>
        </div>
        <p className="muted" style={{ color: 'rgba(255,255,255,.6)' }}>{SITE.tagline}</p>
      </Photo>

      <div className="auth-main">
        <div className="auth-box">
          <Link to="/" className="auth-back">← Back to the website</Link>
          <h1>{applying ? 'Sign in to apply' : 'Sign in'}</h1>
          <p className="muted">
            New applicants and alumni use their mobile number. Staff, faculty and students use their college email.
            We send a one-time code, so there is no password to remember.
          </p>
          {!sent ? (
            <form onSubmit={requestOtp}>
              <Field label="Mobile number or email">
                <input value={contact} onChange={(e) => setContact(e.target.value)} autoFocus required />
              </Field>
              <button disabled={busy}>{busy ? 'Sending…' : 'Send OTP'}</button>
            </form>
          ) : (
            <form onSubmit={verifyOtp}>
              <Field label={`Code sent to ${contact}`}>
                <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" maxLength={8} autoFocus required />
              </Field>
              <button disabled={busy}>{busy ? 'Checking…' : 'Verify & sign in'}</button>
              <p>
                <button type="button" className="link" onClick={() => { setSent(false); setCode(''); setOk(''); }}>
                  Use a different number
                </button>
              </p>
            </form>
          )}
          <Alert error={error} ok={ok} />
        </div>
      </div>
    </div>
  );
}
