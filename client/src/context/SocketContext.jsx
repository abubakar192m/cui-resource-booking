import { createContext, useContext, useEffect, useState } from 'react';
import { refreshAccessToken, tokenStore } from '@/lib/api';
import { createSocket } from '@/lib/socket';
import { useAuth } from './AuthContext';

const SocketContext = createContext({ socket: null, status: 'offline', instance: null });

export function SocketProvider({ children }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [socket, setSocket] = useState(null);
  const [status, setStatus] = useState('offline');
  const [instance, setInstance] = useState(null);

  useEffect(() => {
    if (!userId) return undefined;
    const s = createSocket();
    let lastAuthRetry = 0;

    s.on('connect', () => setStatus('connected'));
    s.on('session:ready', (info) => setInstance(info.instance));
    s.on('disconnect', () => setStatus('reconnecting'));
    s.on('connect_error', (err) => {
      setStatus('reconnecting');
      if (err.message === 'UNAUTHORIZED' && Date.now() - lastAuthRetry > 10_000) {
        lastAuthRetry = Date.now();
        refreshAccessToken().catch(() => {});
      }
    });

    const unsubscribe = tokenStore.subscribe((token) => {
      if (token) s.disconnect().connect();
      else s.disconnect();
    });

    s.connect();
    setSocket(s);
    return () => {
      unsubscribe();
      s.removeAllListeners();
      s.disconnect();
      setSocket(null);
      setStatus('offline');
    };
  }, [userId]);

  return (
    <SocketContext.Provider value={{ socket, status, instance }}>{children}</SocketContext.Provider>
  );
}

export const useSocket = () => useContext(SocketContext);
