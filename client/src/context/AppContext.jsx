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
  const [roulette, setRoulette] = useState(null);
  const [lastRouletteSettled, setLastRouletteSettled] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [vipReadyCount, setVipReadyCount] = useState(0);

  const userRef = useRef(user);
  userRef.current = user;
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;
  const activeRoomRef = useRef(activeRoom);
  activeRoomRef.current = activeRoom;
  const lastTickRef = useRef(null);
  const toastTimersRef = useRef(new Map());

  const dismissToast = useCallback((id) => {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
    const timer = setTimeout(() => {
      toastTimersRef.current.delete(id);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
    toastTimersRef.current.set(id, timer);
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
            const uid = userRef.current?.id;
            if (uid && msg.affectedUserIds?.some((id) => Number(id) === Number(uid))) {
              refreshWallet();
            }
          } else if (msg.type === 'roulette_tick' && msg.roulette) {
            setRoulette(msg.roulette);
          } else if (msg.type === 'roulette_settled' && msg.round) {
            setLastRouletteSettled({ ...msg.round, affectedUserIds: msg.affectedUserIds || [], ts: Date.now() });
            const uid = userRef.current?.id;
            if (uid && msg.affectedUserIds?.some((id) => Number(id) === Number(uid))) {
              refreshWallet();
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

    const onOffline = () => setIsOnline(false);
    const onOnline = () => {
      setIsOnline(true);
      syncStateHttp();
      if (userRef.current) refreshWallet();
    };

    connect();
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    window.addEventListener('focus', onVisibilityOrFocus);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);

    return () => {
      disposed = true;
      clearTimeout(reconnectTimer);
      clearInterval(pingTimer);
      stopFallbackPoll();
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('focus', onVisibilityOrFocus);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      if (ws) ws.close();
    };
  }, [refreshWallet]);

  // Light check for claimable VIP / Daily Check-In count
  useEffect(() => {
    if (!user) {
      setVipReadyCount(0);
      return;
    }
    apiFetch('/api/wallet/vip')
      .then((res) => {
        const v = res.vip;
        if (!v) return;
        const cnt =
          (v.tiers?.filter((t) => t.canClaimLevelUp).length || 0) +
          (v.monthly?.canClaim ? 1 : 0) +
          (v.rebate?.canClaim ? 1 : 0) +
          (!v.checkin?.checkedInToday ? 1 : 0);
        setVipReadyCount(cnt);
      })
      .catch(() => {});
  }, [user, wallet?.balance]);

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
        dismissToast,
        refreshWallet,
        loginSuccess,
        logout,
        lastSettled,
        roulette,
        lastRouletteSettled,
        authReady,
        wsConnected,
        isOnline,
        vipReadyCount,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
