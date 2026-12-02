export interface AllocatableOrderItem {
  id: number
  totalPriceKobo: bigint
}

/**
 * Deterministically allocates a total net paid escrow amount (in kobo) across order items
 * proportionally to each item's `totalPriceKobo` using the Largest Remainder Method.
 * Invariant: sum(allocated) === totalEscrowKobo.
 */
export function allocateEscrowAcrossItems(
  items: AllocatableOrderItem[],
  totalEscrowKobo: bigint,
): Map<number, bigint> {
  const result = new Map<number, bigint>()
  if (items.length === 0 || totalEscrowKobo <= 0n) {
    for (const it of items) result.set(it.id, 0n)
    return result
  }

  const grossSum = items.reduce((acc, it) => acc + it.totalPriceKobo, 0n)
  if (grossSum <= 0n) {
    // Fallback equal split
    const base = totalEscrowKobo / BigInt(items.length)
    let rem = Number(totalEscrowKobo - base * BigInt(items.length))
    for (const it of items) {
      const extra = rem > 0 ? 1n : 0n
      if (rem > 0) rem--
      result.set(it.id, base + extra)
    }
    return result
  }

  const totalFloat = Number(totalEscrowKobo)
  const grossFloat = Number(grossSum)
  let allocatedSum = 0n
  const remainders: Array<{ id: number; idx: number; remainder: number }> = []

  for (const [idx, it] of items.entries()) {
    const raw = (Number(it.totalPriceKobo) / grossFloat) * totalFloat
    const base = BigInt(Math.floor(raw))
    result.set(it.id, base)
    allocatedSum += base
    remainders.push({ id: it.id, idx, remainder: raw - Math.floor(raw) })
  }

  const unallocated = Number(totalEscrowKobo - allocatedSum)
  remainders.sort((a, b) => b.remainder - a.remainder || a.idx - b.idx)

  for (let i = 0; i < unallocated; i++) {
    const target = remainders[i % remainders.length]
    if (target) {
      result.set(target.id, (result.get(target.id) || 0n) + 1n)
    }
  }

  return result
}
