import { useEffect } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../features/auth/AuthContext";
import "./layout.css";

/** Application shell: primary navigation and the page outlet. */
export function AppLayout() {
  const { state, signOut } = useAuth();
  const { pathname } = useLocation();
  const isPreview = pathname.startsWith("/__preview/");
  const homePath = isPreview ? "/__preview/dashboard" : "/home";
  useEffect(() => {
    const names: Record<string, string> = { "/home": "Home", "/library": "Library", "/review": "To review", "/browse": "Read through", "/progress": "Progress", "/settings": "Settings", "/sources/new": "Add source material", "/generate": "Generate cards" };
    const section = isPreview ? "Home" : names[pathname] ?? (pathname.startsWith("/study") ? "Studying" : pathname.startsWith("/decks") ? "Deck" : pathname.startsWith("/sources") ? "Source" : "WitLab");
    document.title = section === "WitLab" ? "WitLab" : `${section} · WitLab`;
  }, [pathname, isPreview]);
  const user = state.status === "signed-in" ? state.user : null;
  const initial = (user?.displayName ?? user?.email ?? "?").charAt(0).toUpperCase();
  return (
    <div className="wl-shell">
      <aside className="wl-sidebar">
        <Link to="/" className="wl-brand" aria-label="WitLab home">
          <span className="wl-brand__tile" aria-hidden="true">W</span>
          <span>WitLab</span>
        </Link>
        <nav aria-label="Primary" className="wl-nav">
          <NavLink to={homePath} end>
            <IconHome /> Home
          </NavLink>
          <NavLink to="/browse">
            <IconStudy /> Study
          </NavLink>
          <NavLink to="/sources/new">
            <IconCreate /> Create
          </NavLink>
          <NavLink to="/library">
            <IconLibrary /> Library
          </NavLink>
          <NavLink to="/progress">
            <IconProgress /> Progress
          </NavLink>
        </nav>
        {user && (
          <div className="wl-user">
            <span className="wl-user__avatar" aria-hidden="true">{initial}</span>
            <Link to="/settings" className="wl-user__profile">
              <span className="wl-user__name" title={user.email}>{user.displayName ?? user.email}</span>
              <span className="wl-user__settings"><IconSettings /> Profile &amp; settings</span>
            </Link>
            <button type="button" className="wl-user__signout" aria-label="Sign out" title="Sign out" onClick={() => void signOut()}>
              <IconSignOut />
            </button>
          </div>
        )}
      </aside>
      <main className="wl-main">
        <div className="wl-content">
          <Outlet />
        </div>
      </main>
      <nav aria-label="Primary" className="wl-bottomnav">
        <NavLink to={homePath} end aria-label="Home">
          <IconHome /><span className="wl-sr">Home</span>
        </NavLink>
        <NavLink to="/browse" aria-label="Study">
          <IconStudy /><span className="wl-sr">Study</span>
        </NavLink>
        <NavLink to="/sources/new" aria-label="Create">
          <IconCreate /><span className="wl-sr">Create</span>
        </NavLink>
        <NavLink to="/library" aria-label="Library">
          <IconLibrary /><span className="wl-sr">Library</span>
        </NavLink>
        <NavLink to="/progress" aria-label="Progress">
          <IconProgress /><span className="wl-sr">Progress</span>
        </NavLink>
      </nav>
    </div>
  );
}

function IconHome() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
    </svg>
  );
}
function IconStudy() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="4" width="14" height="16" rx="2" />
      <path d="M8 8h6M8 12h6M8 16h4M20 7v13" />
    </svg>
  );
}
function IconCreate() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
function IconLibrary() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 10h18M9 4v16" />
    </svg>
  );
}
function IconProgress() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20V10M10 20V4M16 20v-6M22 20V8" />
    </svg>
  );
}
function IconSettings() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}
function IconSignOut() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 17l5-5-5-5M15 12H3M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
    </svg>
  );
}
