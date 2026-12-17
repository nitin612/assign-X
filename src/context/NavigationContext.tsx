/* Clean HTML5 Pathname Router for AssignX (No # signs) */
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { prefersReducedMotion } from '../lib/motion';
import { getDeviceKind, track } from '../lib/analytics';

export interface RouteInfo {
  path: string;
  params: Record<string, string>;
  query: Record<string, string>;
}

interface NavigationContextType {
  currentRoute: RouteInfo;
  routeState: Record<string, unknown> | null;
  navigate: (route: string, state?: Record<string, unknown> | null) => void;
  /** Drops one-time route state (for example the hero prompt) once a page has read it. */
  clearRouteState: () => void;
  goBack: () => void;
}

const NavigationContext = createContext<NavigationContextType | undefined>(undefined);

function parsePath(pathname: string, search: string = window.location.search): RouteInfo {
  let clean = pathname.trim();
  if (!clean) clean = '/';

  const query: Record<string, string> = {};
  if (search) {
    new URLSearchParams(search).forEach((val, key) => {
      query[key] = val;
    });
  }

  const segments = clean.split('/').filter(Boolean);
  const params: Record<string, string> = {};

  if (segments[0] === 'work' && segments[1] === 'new') {
    return { path: '/work/new', params, query };
  }

  if (segments[0] === 'work' && segments[1]) {
    params.projectId = segments[1];
    if (segments[2]) {
      params.tab = segments[2];
    }
  } else if (segments[0] === 'submitted' && segments[1]) {
    params.requestId = segments[1];
  }

  const path = segments.length === 0 ? '/' : '/' + segments[0];

  return {
    path,
    params,
    query,
  };
}

export const NavigationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [routeState, setRouteState] = useState<Record<string, unknown> | null>(null);
  const [currentRoute, setCurrentRoute] = useState<RouteInfo>(() => {
    if (window.location.hash) {
      const cleanFromHash = window.location.hash.replace(/^#\/?/, '');
      if (cleanFromHash && cleanFromHash !== 'landing' && cleanFromHash !== 'dashboard') {
        window.history.replaceState({}, '', '/' + cleanFromHash);
        return parsePath('/' + cleanFromHash);
      }
      window.history.replaceState({}, '', '/');
      return parsePath('/');
    }
    return parsePath(window.location.pathname);
  });

  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState({}, '', window.location.pathname || '/');
    }

    const handlePopState = () => {
      setRouteState(null);
      setCurrentRoute(parsePath(window.location.pathname));
      window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    track('page_viewed', {
      path: currentRoute.path,
      referrer: typeof document !== 'undefined' ? document.referrer : '',
      device: getDeviceKind(),
    });
  }, [currentRoute.path]);

  const navigate = (route: string, state: Record<string, unknown> | null = null) => {
    const cleanRoute = route.startsWith('/') ? route : `/${route}`;
    window.history.pushState({}, '', cleanRoute);
    const url = new URL(cleanRoute, window.location.origin);
    setRouteState(state);
    setCurrentRoute(parsePath(url.pathname, url.search));
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  const goBack = () => {
    window.history.back();
  };

  const clearRouteState = useCallback(() => setRouteState(null), []);

  return (
    <NavigationContext.Provider value={{ currentRoute, routeState, navigate, clearRouteState, goBack }}>
      {children}
    </NavigationContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useNavigation = () => {
  const context = useContext(NavigationContext);
  if (!context) {
    throw new Error('useNavigation must be used within NavigationProvider');
  }
  return context;
};
