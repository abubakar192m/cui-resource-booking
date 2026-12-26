import { io } from 'socket.io-client';
import { tokenStore } from './api';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || undefined;

export function createSocket() {
  const options = {
    autoConnect: false,
    withCredentials: true,
    transports: ['websocket', 'polling'],
    auth: (cb) => cb({ token: tokenStore.get() }),
  };
  return SOCKET_URL ? io(SOCKET_URL, options) : io(options);
}
