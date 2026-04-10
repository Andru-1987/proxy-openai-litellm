const COLORS = {
  reset: "\x1b[0m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  cyan: "\x1b[36m",
  gray: "\x1b[90m",
};

function timestamp(): string {
  return new Date().toISOString().replace("T", " ").substring(0, 19);
}

export const logger = {
  info: (msg: string): void =>
    console.log(`${COLORS.cyan}[${timestamp()}] INFO${COLORS.reset}  ${msg}`),
  success: (msg: string): void =>
    console.log(`${COLORS.green}[${timestamp()}] OK${COLORS.reset}    ${msg}`),
  warn: (msg: string): void =>
    console.warn(`${COLORS.yellow}[${timestamp()}] WARN${COLORS.reset}  ${msg}`),
  error: (msg: string): void =>
    console.error(`${COLORS.red}[${timestamp()}] ERROR${COLORS.reset} ${msg}`),
  debug: (msg: string): void => {
    if (process.env.DEBUG === "true") {
      console.log(`${COLORS.gray}[${timestamp()}] DEBUG ${msg}${COLORS.reset}`);
    }
  },
};