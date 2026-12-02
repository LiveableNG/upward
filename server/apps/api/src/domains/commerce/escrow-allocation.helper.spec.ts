import { allocateEscrowAcrossItems } from './escrow-allocation.helper'

describe('allocateEscrowAcrossItems', () => {
  it('allocates exact paid amount proportionally with zero kobo drift on odd remainders', () => {
    const items = [
      { id: 1, totalPriceKobo: 10000n },
      { id: 2, totalPriceKobo: 10000n },
      { id: 3, totalPriceKobo: 10000n },
    ]
    const totalPaid = 10000n // e.g., voucher discount applied

    const result = allocateEscrowAcrossItems(items, totalPaid)
    const sum = Array.from(result.values()).reduce((acc, v) => acc + v, 0n)

    expect(sum).toBe(totalPaid)
    expect(result.get(1)).toBe(3334n)
    expect(result.get(2)).toBe(3333n)
    expect(result.get(3)).toBe(3333n)
  })

  it('allocates exact paid amount when delivery fees increase total above item subtotal', () => {
    const items = [
      { id: 10, totalPriceKobo: 250000n },
      { id: 20, totalPriceKobo: 750000n },
    ]
    const totalPaid = 1200000n // includes ₦2,000 delivery fee

    const result = allocateEscrowAcrossItems(items, totalPaid)
    const sum = Array.from(result.values()).reduce((acc, v) => acc + v, 0n)

    expect(sum).toBe(totalPaid)
    expect(result.get(10)).toBe(300000n)
    expect(result.get(20)).toBe(900000n)
  })

  it('returns 0n for all items when totalPaid is 0n (100% voucher covered)', () => {
    const items = [
      { id: 1, totalPriceKobo: 50000n },
      { id: 2, totalPriceKobo: 30000n },
    ]

    const result = allocateEscrowAcrossItems(items, 0n)
    expect(result.get(1)).toBe(0n)
    expect(result.get(2)).toBe(0n)
  })

  it('handles empty item list safely', () => {
    const result = allocateEscrowAcrossItems([], 50000n)
    expect(result.size).toBe(0)
  })
})
