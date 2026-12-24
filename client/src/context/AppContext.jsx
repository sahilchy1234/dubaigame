import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiFetch, getToken, setToken } from '../utils/api';
import { playTone } from '../utils/sound';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [wallet, setWallet] = useState({ balance: 0, locked_balance: 0 });
  const [rooms, setRooms] = useState({});
  const [activeRoom, setActiveRoom] = useState('30s');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [toasts, setToasts] = useState([]);
  const [lastSettled, setLastSettled] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);

  const userRef = useRef(user);
  userRef.current = user;
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;
  const activeRoomRef = useRef(activeRoom);
  activeRoomRef.current = activeRoom;
  const lastTickRef = useRef(null);

  const notify = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const refreshWallet = useCallback(async () => {
    if (!getToken()) return;
    try {
      const data = await apiFetch('/api/wallet/balance');
      setWallet(data.wallet);
    } catch {
      // ignore transient errors
    }
  }, []);

  const loadSession = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setAuthReady(true);
      return;
    }
    try {
      const data = await apiFetch('/api/auth/me');
      setUser(data.user);
      setWallet(data.wallet);
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    loadSession();
    apiFetch('/api/game/state')
      .then((d) => setRooms(d.rooms || {}))
      .catch(() => {});
  }, [loadSession]);

  // WebSocket live connection with heartbeat, visibility sync & HTTP fallback
  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const envWs = import.meta.env.VITE_WS_URL;
    const envApi = import.meta.env.VITE_API_URL;
    const wsUrl = envWs
      ? envWs
      : envApi
      ? `${envApi.replace(/^http/, 'ws').replace(/\/+$/, '')}/ws`
      : `${protocol}://${window.location.host}/ws`;
    let ws;
    let reconnectTimer;
    let pingTimer;
    let fallbackPollTimer;
    let disposed = false;

    const syncStateHttp = () => {
      apiFetch('/api/game/state')
        .then((d) => {
          if (d.rooms) setRooms(d.rooms);
        })
        .catch(() => {});
    };

    const startFallbackPoll = () => {
      if (fallbackPollTimer) return;
      fallbackPollTimer = setInterval(syncStateHttp, 2000);
    };

    const stopFallbackPoll = () => {
      if (fallbackPollTimer) {
        clearInterval(fallbackPollTimer);
        fallbackPollTimer = null;
      }
    };

    const connect = () => {
      if (disposed) return;
      ws = new WebSocket(wsUrl);
      ws.onopen = () => {
        setWsConnected(true);
        stopFallbackPoll();
        clearInterval(pingTimer);
        pingTimer = setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 20000);
      };
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'tick' && msg.rooms) {
            setRooms(msg.rooms);
            const cur = msg.rooms[activeRoomRef.current];
            if (cur && cur.remaining >= 1 && cur.remaining <= 5 && lastTickRef.current !== cur.remaining) {
              lastTickRef.current = cur.remaining;
              playTone('tick', soundRef.current);
            } else if (cur && cur.remaining > 5) {
              lastTickRef.current = null;
            }
          } else if (msg.type === 'round_settled') {
            setLastSettled({ ...msg.round, affectedUserIds: msg.affectedUserIds || [], ts: Date.now() });
            if (userRef.current && msg.affectedUserIds?.includes(userRef.current.id)) {
              refreshWallet();
              playTone('win', soundRef.current);
            }
          }
        } catch {
          // ignore
        }
      };
      ws.onerror = () => {
        setWsConnected(false);
        startFallbackPoll();
      };
      ws.onclose = () => {
        setWsConnected(false);
        clearInterval(pingTimer);
        startFallbackPoll();
        if (!disposed) {
          reconnectTimer = setTimeout(connect, 2000);
        }
      };
    };

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncStateHttp();
        if (userRef.current) refreshWallet();
        if (!ws || ws.readyState === WebSocket.CLOSED) {
          clearTimeout(reconnectTimer);
          connect();
        }
      }
    };

    connect();
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    window.addEventListener('focus', onVisibilityOrFocus);

    return () => {
      disposed = true;
      clearTimeout(reconnectTimer);
      clearInterval(pingTimer);
      stopFallbackPoll();
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('focus', onVisibilityOrFocus);
      if (ws) ws.close();
    };
  }, [refreshWallet]);

  const loginSuccess = useCallback((data) => {
    setToken(data.token);
    setUser(data.user);
    setWallet(data.wallet);
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setWallet({ balance: 0, locked_balance: 0 });
    notify('Logged out', 'info');
  }, [notify]);

  return (
    <AppContext.Provider
      value={{
        user,
        wallet,
        setWallet,
        rooms,
        activeRoom,
        setActiveRoom,
        soundEnabled,
        setSoundEnabled,
        toasts,
        notify,
        refreshWallet,
        loginSuccess,
        logout,
        lastSettled,
        authReady,
        wsConnected,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
