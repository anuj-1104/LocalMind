 /**
 * WebSocket manager for `ws/chat`.
 * Mirrors Android WebSocketManager (http→ws, https→wss, token query param).
 */
import {SecureStorage} from './secureStorage';
import {useSettingsStore} from '../store/settingsStore';

type MessageHandler = (text: string) => void;
type LifecycleHandler = (event: string) => void;

class WebSocketManager {
  private socket: WebSocket | null = null;
  private messageHandler: MessageHandler | null = null;
  private lifecycleHandler: LifecycleHandler | null = null;
  private connectPromise: Promise<void> | null = null;

  connect(messageHandler: MessageHandler, lifecycleHandler?: LifecycleHandler): Promise<void> {
    this.messageHandler = messageHandler;
    this.lifecycleHandler = lifecycleHandler ?? null;
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    if (this.connectPromise) return this.connectPromise;
    this.connectPromise = this.open();
    return this.connectPromise;
  }

  private async open(): Promise<void> {
    const base = useSettingsStore.getState().serverUrl;
    const token = await SecureStorage.getAccessToken();
    const wsBase = base.replace('http://', 'ws://').replace('https://', 'wss://');
    const url = `${wsBase}ws/chat?token=${encodeURIComponent(token ?? '')}`;

    return new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(url);
      this.socket = ws;

      ws.onopen = () => {
        this.lifecycleHandler?.('open');
        resolve();
      };
      ws.onmessage = e => {
        this.messageHandler?.(String(e.data ?? ''));
      };
      ws.onerror = () => {
        this.socket = null;
        this.connectPromise = null;
        this.lifecycleHandler?.('error');
        reject(new Error('WebSocket connection error'));
      };
      ws.onclose = () => {
        this.socket = null;
        this.connectPromise = null;
        this.lifecycleHandler?.('close');
      };
    });
  }

  send(obj: unknown): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(obj));
    }
  }

  disconnect(): void {
    try {
      this.socket?.close(1000, 'Client close');
    } catch {
      /* noop */
    }
    this.socket = null;
    this.connectPromise = null;
  }
}

export const websocketManager = new WebSocketManager();
