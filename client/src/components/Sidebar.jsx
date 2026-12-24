import { NavLink, Link, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  Star,
  Bell,
  BarChart3,
  ClipboardList,
  LogOut,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/businesses', icon: Building2, label: 'Businesses' },
  { to: '/reviews', icon: Star, label: 'Reviews' },
  { to: '/notifications', icon: Bell, label: 'Notifications' },
  { to: '/analytics', icon: BarChart3, label: 'Analytics' },
];

const Sidebar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const visibleNavItems = user?.role === 'admin'
    ? [...NAV_ITEMS, { to: '/audit-logs', icon: ClipboardList, label: 'Audit Logs' }]
    : NAV_ITEMS;

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <aside className="sidebar">
      <Link to="/dashboard" className="sidebar-logo">
        <div className="sidebar-logo-icon">
          <Sparkles size={18} />
        </div>
        <div className="sidebar-logo-text">
          <h2>ReviewPilot</h2>
          <span>AI Review Manager</span>
        </div>
      </Link>

      <nav className="sidebar-nav">
        <div className="sidebar-section-label">Main Navigation</div>
        {visibleNavItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            end={to === '/dashboard'}
          >
            <span className="nav-icon">
              <Icon size={18} />
            </span>
            <span className="nav-label">{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-footer">
        {user && (
          <div className="user-info">
            <div className="user-avatar">
              {user.name?.charAt(0).toUpperCase()}
            </div>
            <div className="user-details">
              <div className="user-name">{user.name}</div>
              <div className="user-role">{user.role}</div>
            </div>
          </div>
        )}
        <button className="btn-logout" onClick={handleLogout} title="Sign out of ReviewPilot">
          <LogOut size={16} />
          <span>Sign out</span>
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
