/* Mobile Bottom Bar Component (PRD 9.1: 5 items, with Help inside Settings) */
import React from 'react';
import { Bell, Gift, LayoutDashboard, PlusCircle, Settings } from 'lucide-react';
import { useNavigation } from '../../context/NavigationContext';

export const MobileNavigation: React.FC = () => {
  const { currentRoute, navigate } = useNavigation();

  const items = [
    { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    { label: 'New task', path: '/create', icon: PlusCircle, highlight: true },
    { label: 'Credits', path: '/credits', icon: Gift },
    { label: 'Alerts', path: '/notifications', icon: Bell },
    { label: 'Settings', path: '/settings', icon: Settings },
  ];

  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
      {items.map((item) => {
        const Icon = item.icon;
        const active = currentRoute.path === item.path;

        return (
          <button
            key={item.path}
            type="button"
            className={`mobile-bottom-item ${active ? 'active' : ''}`}
            onClick={() => navigate(item.path)}
          >
            <Icon
              size={item.highlight ? 22 : 18}
              strokeWidth={active || item.highlight ? 2.2 : 1.8}
              color={item.highlight ? '#EE6B50' : undefined}
            />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
