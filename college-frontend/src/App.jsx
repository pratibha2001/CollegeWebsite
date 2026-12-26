import { useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api, clearSession, loadSession, saveSession, getToken } from './api.js';
import Login from './pages/Login.jsx';
import Home from './pages/Home.jsx';
import HomePage from './site/HomePage.jsx';
import ProgrammesPage from './site/ProgrammesPage.jsx';
import Logo from './site/Logo.jsx';
import MyApplications from './pages/applicant/MyApplications.jsx';
import ApplicationDetail from './pages/applicant/ApplicationDetail.jsx';
import ReviewQueue from './pages/staff/ReviewQueue.jsx';
import ReviewDetail from './pages/staff/ReviewDetail.jsx';
import MeritLists from './pages/staff/MeritLists.jsx';
import Refunds from './pages/staff/Refunds.jsx';
import AuditLog from './pages/staff/AuditLog.jsx';
import StudentHome from './pages/student/StudentHome.jsx';
import FacultyHome from './pages/student/FacultyHome.jsx';
import OfficeHome from './pages/office/OfficeHome.jsx';
import AlumniHome from './pages/alumni/AlumniHome.jsx';
import { navFor } from './nav.js';

export default function App() {
  const [user, setUser] = useState(loadSession);
  const location = useLocation();
  const navigate = useNavigate();

  // a 401 anywhere clears the session; reflect that here
  useEffect(() => {
    const onCleared = () => setUser(null);
    window.addEventListener('session-cleared', onCleared);
    return () => window.removeEventListener('session-cleared', onCleared);
  }, []);

  // refresh the name from the server once per load (also proves the token is still valid)
  useEffect(() => {
    if (!getToken()) return;
    api('/auth/me')
      .then((me) => {
        const m = me?.user ?? me ?? {};
        const fullName = m.fullName ?? m.FullName;
        if (fullName) setUser((u) => (u ? { ...u, fullName } : u));
      })
      .catch(() => {});
  }, []);

  // admitted students may not have the STUDENT role yet; show "My studies" if a student record exists
  useEffect(() => {
    if (!user || user.roles.includes('STUDENT_RECORD')) return;
    api('/student/me')
      .then(() => setUser((u) => (u ? { ...u, roles: [...u.roles, 'STUDENT_RECORD'] } : u)))
      .catch(() => {});
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const onLogin = (token, u) => {
    saveSession(token, u);
    setUser(loadSession());
  };
  // go to the website home so the next person does not land on this user's last page
  const logout = () => { clearSession(); setUser(null); navigate('/', { replace: true }); };

  // public website pages work signed in or out
  const publicRoutes = [
    <Route key="home" path="/" element={<HomePage user={user} />} />,
    <Route key="programmes" path="/programmes" element={<ProgrammesPage user={user} />} />,
  ];

  if (!user) {
    return (
      <Routes>
        {publicRoutes}
        <Route path="/login" element={<Login onLogin={onLogin} />} />
        <Route path="*" element={<Navigate to="/login" state={{ from: location.pathname + location.search }} replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      {publicRoutes}
      <Route path="/login" element={<Navigate to="/portal" replace />} />
      <Route path="*" element={<Portal user={user} logout={logout} />} />
    </Routes>
  );
}

function Portal({ user, logout }) {
  return (
    <Shell user={user} onLogout={logout}>
      <Routes>
        <Route path="/portal" element={<Home user={user} />} />
        <Route path="/applications" element={<MyApplications />} />
        <Route path="/applications/:id" element={<ApplicationDetail />} />
        <Route path="/review" element={<ReviewQueue />} />
        <Route path="/review/:id" element={<ReviewDetail />} />
        <Route path="/merit-lists" element={<MeritLists />} />
        <Route path="/refunds" element={<Refunds />} />
        <Route path="/audit" element={<AuditLog />} />
        <Route path="/student/*" element={<StudentHome />} />
        <Route path="/faculty/*" element={<FacultyHome />} />
        <Route path="/office/*" element={<OfficeHome />} />
        <Route path="/alumni/*" element={<AlumniHome />} />
        <Route path="*" element={<p className="card">Page not found.</p>} />
      </Routes>
    </Shell>
  );
}

function Shell({ user, onLogout, children }) {
  const links = navFor(user);
  return (
    <>
      <header className="topbar">
        <Logo to="/portal" />
        <nav className="topnav">
          <NavLink to="/portal" end>Home</NavLink>
          {links.map((n) => <NavLink key={n.to} to={n.to}>{n.label}</NavLink>)}
        </nav>
        <div className="me">
          <NavLink to="/" className="site-link">Website</NavLink>
          <span>{user.fullName || `User ${user.id}`}</span>
          <button className="link light" onClick={onLogout}>Log out</button>
        </div>
      </header>
      <main>{children}</main>
    </>
  );
}
