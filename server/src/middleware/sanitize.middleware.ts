import type { NextFunction, Request, RequestHandler, Response } from 'express';

const MAX_SANITIZE_DEPTH = 20;
const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function stripControlChars(input: string): string {
  let clean = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    const isAllowedControl = code === 9 || code === 10 || code === 13;
    const isUnsafeControl = (code >= 0 && code <= 31 && !isAllowedControl) || code === 127;
    if (!isUnsafeControl) {
      clean += input[i];
    }
  }
  return clean;
}

function sanitizeArrayInPlace(arr: unknown[], depth: number): void {
  if (depth > MAX_SANITIZE_DEPTH) return;

  for (let i = 0; i < arr.length; i += 1) {
    const item = arr[i];
    if (typeof item === 'string') {
      arr[i] = stripControlChars(item);
    } else if (Array.isArray(item)) {
      sanitizeArrayInPlace(item, depth + 1);
    } else if (item !== null && typeof item === 'object' && !(item instanceof Date)) {
      sanitizeObjectInPlace(item as Record<string, unknown>, depth + 1);
    }
  }
}

function sanitizeObjectInPlace(obj: Record<string, unknown>, depth = 0): void {
  if (depth > MAX_SANITIZE_DEPTH) return;

  for (const key of Object.keys(obj)) {
    if (key.startsWith('$') || key.includes('.') || BLOCKED_KEYS.has(key)) {
      delete obj[key];
      continue;
    }

    const value = obj[key];
    if (typeof value === 'string') {
      obj[key] = stripControlChars(value);
    } else if (Array.isArray(value)) {
      sanitizeArrayInPlace(value, depth + 1);
    } else if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
      sanitizeObjectInPlace(value as Record<string, unknown>, depth + 1);
    }
  }
}

/**
 * Recursively strips MongoDB query operators ($-prefixed and dotted keys),
 * prototype-pollution keys, and unsafe ASCII control characters from req.body,
 * req.params, and req.query in-place.
 */
export const sanitizeInput: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
  if (req.body && typeof req.body === 'object') {
    if (Array.isArray(req.body)) {
      sanitizeArrayInPlace(req.body, 0);
    } else {
      sanitizeObjectInPlace(req.body as Record<string, unknown>, 0);
    }
  }

  if (req.params && typeof req.params === 'object') {
    sanitizeObjectInPlace(req.params as Record<string, unknown>, 0);
  }

  if (req.query && typeof req.query === 'object') {
    sanitizeObjectInPlace(req.query as Record<string, unknown>, 0);
  }

  next();
};
