import { Buffer } from 'node:buffer'

export class InputError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

export const string = { type: 'string' }
export const integer = { type: 'integer' }
export function array(items) {
  return { type: 'array', items }
}
export function object(properties) {
  return {
    type: 'object',
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  }
}

export function fields(value, required, optional = []) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || !required.every(key => Object.hasOwn(value, key))
    || !Object.keys(value).every(key => required.includes(key) || optional.includes(key)))
    throw new InputError('Unexpected or missing fields.')
}

export function label(value, limit = 512) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit)
    throw new InputError('Invalid text or text length.')
  return value.trim()
}

export function webUrl(value, limit = 8192) {
  const text = label(value, limit)
  const url = URL.parse(text)
  if (!/^https?:\/\//i.test(text) || !url || url.username || url.password)
    throw new InputError('Expected an HTTP or HTTPS URL without credentials.')
  return text
}

export function list(value, minimum, maximum) {
  if (!Array.isArray(value) || value.length < minimum || value.length > maximum)
    throw new InputError('Invalid list length.')
  return value
}

export function id(value) {
  if (!Number.isSafeInteger(value))
    throw new InputError('Invalid identifier.')
  return value
}

export const catalogLimit = 4 * 1024 * 1024

export async function readJson(stream, limit) {
  const chunks = []
  let size = 0
  for await (const chunk of stream) {
    size += chunk.length
    if (size > limit)
      throw new InputError('Request exceeds the size limit.', 413)
    chunks.push(chunk)
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
  }
  catch {
    throw new InputError('Expected UTF-8 JSON.')
  }
}
