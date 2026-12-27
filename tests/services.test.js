// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { isEbirdConfigured, fetchRegionHotspots } from '../src/services/ebirdApi'
import { setEbirdApiKey, clearEbirdApiKey } from '../src/services/apiKeyStorage'
import { addCustomLocation } from '../src/services/customLocations'
import { validateLocation } from '../src/utils/locationValidation'
import { fetchInBatches } from '../src/utils/fetchInBatches'

beforeEach(() => localStorage.clear())
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs() })

describe('eBird key', () => {
  it('ignores any build-time key', async () => {
    vi.stubEnv('VITE_EBIRD_API_KEY', 'shared-key')
    expect(isEbirdConfigured()).toBe(false)
    await expect(fetchRegionHotspots('US-TX')).rejects.toThrow('not configured')
  })

  it('uses the key the user saved', () => {
    setEbirdApiKey('user-key')
    expect(isEbirdConfigured()).toBe(true)
  })
})

describe('storage failures', () => {
  it('are thrown to the caller', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceeded') })
    expect(() => setEbirdApiKey('k')).toThrow('Could not save the API key')
    expect(() => clearEbirdApiKey()).toThrow('Could not save the API key')
    expect(() => addCustomLocation({ name: 'x', lat: 1, lon: 2 })).toThrow('Could not save your locations')
  })
})

describe('location validation', () => {
  it('reports every problem at once', () => {
    expect(Object.keys(validateLocation({ name: '', lat: '', lon: '999' }))).toEqual(['name', 'lat', 'lon'])
  })

  it('accepts zero coordinates', () => {
    expect(validateLocation({ name: 'Null Island', lat: '0', lon: '0' })).toEqual({})
  })
})

describe('batched requests', () => {
  it('keeps successes when others fail', async () => {
    const tasks = [async () => 1, async () => { throw new Error('no') }, async () => 3]
    const results = await fetchInBatches(tasks, 2, 0)
    expect(results.map(r => r.status)).toEqual(['fulfilled', 'rejected', 'fulfilled'])
  })
})

describe('deployment config', () => {
  it('rewrites deep links to the single page app', () => {
    const { rewrites } = JSON.parse(readFileSync('vercel.json', 'utf8'))
    expect(rewrites).toEqual([{ source: '/(.*)', destination: '/index.html' }])
  })

  it('does not allow inline scripts', () => {
    const policy = readFileSync('index.html', 'utf8').match(/script-src [^;]*/)[0]
    expect(policy).toBe("script-src 'self'")
  })
})
