/**
 * LocalMind Mobile Logger.
 * - In development (__DEV__ === true), outputs nicely formatted console messages.
 * - In production, debug and trace logs are completely silenced to prevent sensitive data leakage.
 */

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

class Logger {
  private format(level: LogLevel, tag: string, message: string, ...args: unknown[]) {
    const timestamp = new Date().toISOString().substring(11, 19);
    return [`[${timestamp}] [${level.toUpperCase()}] [${tag}] ${message}`, ...args];
  }

  debug(tag: string, message: string, ...args: unknown[]) {
    if (__DEV__) {
      console.debug(...this.format('debug', tag, message, ...args));
    }
  }

  info(tag: string, message: string, ...args: unknown[]) {
    if (__DEV__) {
      console.info(...this.format('info', tag, message, ...args));
    }
  }

  warn(tag: string, message: string, ...args: unknown[]) {
    console.warn(...this.format('warn', tag, message, ...args));
  }

  error(tag: string, message: string, error?: unknown, ...args: unknown[]) {
    console.error(...this.format('error', tag, message, error, ...args));
  }
}

export const logger = new Logger();
