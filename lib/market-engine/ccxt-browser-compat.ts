/**
 * Browser-only compatibility for CCXT's WebSocket transport.
 *
 * CCXT 4.5.84 configures native WebSockets with `binaryType = "arraybuffer"`,
 * but its message decoder still reads binary frames as though they were a
 * Node Buffer/Uint8Array. HTX sends every public frame as gzip-compressed
 * binary, so an unwrapped ArrayBuffer throws before HTX can process its ping.
 */

const CCXT_BROWSER_TIMEOUT_PATCH = Symbol.for('wows.ccxt.browser-timeout-close');

interface TimeoutClient {
  url: string;
  isOpen(): boolean;
  onError(error: Error): void;
  connection?: { close(code?: number): void };
}

/** Preserve CCXT's timeout rejection, but never send reserved wire code 1006. */
export function patchCcxtBrowserTimeout(
  prototype: Record<PropertyKey, unknown>,
  TimeoutError: new (message: string) => Error,
): void {
  if (prototype[CCXT_BROWSER_TIMEOUT_PATCH]) return;
  prototype.onConnectionTimeout = function (this: TimeoutClient) {
    if (this.isOpen()) return;
    const connection = this.connection;
    this.onError(new TimeoutError(`Connection to ${this.url} failed due to a connection timeout`));
    // 1006 describes an abnormal closure locally; browsers forbid transmitting it.
    connection?.close(1000);
  };
  Object.defineProperty(prototype, CCXT_BROWSER_TIMEOUT_PATCH, { value: true });
}

const CCXT_BROWSER_BINARY_PATCH = Symbol.for('wows.ccxt.browser-binary-frame');

class Utf8BinaryFrame extends Uint8Array {
  override toString(): string {
    return new TextDecoder().decode(this);
  }
}

export function normalizeCcxtBrowserMessageEvent<T extends { data: unknown }>(event: T): T {
  const data = event.data;
  if (typeof ArrayBuffer === 'undefined' || !(data instanceof ArrayBuffer)) {
    return event;
  }

  // The Uint8Array fields satisfy CCXT's gzip/inflate path. The UTF-8
  // toString keeps CCXT's uncompressed-binary path correct for other venues.
  return { data: new Utf8BinaryFrame(data) } as T;
}

export async function installCcxtBrowserWebSocketCompat(): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    let prototype: (Record<PropertyKey, unknown> & { onMessage: (event: { data: unknown }) => void }) | null = null;
    try {
      const { default: Client } = await import('../../node_modules/ccxt/js/src/base/ws/Client.js');
      prototype = Client.prototype as unknown as typeof prototype;
    } catch {
      // Fallback: obtain Client prototype from an exchange instance if direct relative path is unresolvable
      const ccxt = await import('ccxt');
      type ProbeExchange = {
        client?: (url: string) => unknown;
        clients?: Record<string, unknown>;
      };
      const ExchangeCtor = ccxt.binance || ccxt.okx;
      if (typeof ExchangeCtor === 'function') {
        const dummy = new (ExchangeCtor as new () => ProbeExchange)();
        if (typeof dummy.client === 'function') {
          const clientInstance = dummy.client('wss://wows-compat-probe.invalid');
          prototype = Object.getPrototypeOf(clientInstance);
          if (dummy.clients && dummy.clients['wss://wows-compat-probe.invalid']) {
            delete dummy.clients['wss://wows-compat-probe.invalid'];
          }
        }
      }
    }

    if (!prototype) return;
    const { RequestTimeout } = await import('../../node_modules/ccxt/js/src/base/errors.js');
    patchCcxtBrowserTimeout(prototype, RequestTimeout);
    if (prototype[CCXT_BROWSER_BINARY_PATCH]) return;

    const originalOnMessage = prototype.onMessage;
    prototype.onMessage = function patchedOnMessage(
      this: unknown,
      event: { data: unknown },
    ): void {
      originalOnMessage.call(this, normalizeCcxtBrowserMessageEvent(event));
    };

    Object.defineProperty(prototype, CCXT_BROWSER_BINARY_PATCH, {
      value: true,
      configurable: false,
      enumerable: false,
      writable: false,
    });
  } catch (error) {
    console.warn('[CCXT] Browser WebSocket compat patch failed to apply:', error);
  }
}
