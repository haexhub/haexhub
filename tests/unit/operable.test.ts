import { describe, expect, it } from 'vitest'

import { isOperable } from '~/lib/ha/operable'

describe('isOperable', () => {
  it('is true for an available light and an available switch', () => {
    expect(isOperable('light', 'available')).toBe(true)
    expect(isOperable('switch', 'available')).toBe(true)
  })

  it('is false for a domain other than light or switch', () => {
    expect(isOperable('sensor', 'available')).toBe(false)
    expect(isOperable('climate', 'available')).toBe(false)
    expect(isOperable('binary_sensor', 'available')).toBe(false)
  })

  it('is false for a light or switch that is unavailable or unknown', () => {
    expect(isOperable('light', 'unavailable')).toBe(false)
    expect(isOperable('switch', 'unknown')).toBe(false)
  })

  it('does not treat a domain that merely starts with light or switch as operable', () => {
    expect(isOperable('lightning', 'available')).toBe(false)
    expect(isOperable('switch_x', 'available')).toBe(false)
  })
})
