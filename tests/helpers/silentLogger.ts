import type { Logger } from '../../src/types/logger.js';

const ignore = (): void => {};

export const silentLogger: Logger = { info: ignore, warn: ignore, error: ignore };
