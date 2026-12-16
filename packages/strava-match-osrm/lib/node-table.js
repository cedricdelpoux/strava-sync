import fs from "node:fs"

// OSRM returns node ids only: this table gives the way of a pair of nodes.
// Binary file: a 16-byte header (magic, number of ways, number of records),
// the way ids as float64, then the records sorted by node, one uint64 each:
// the node id shifted by 24 bits, plus the index of the way in the way ids.
const FILE_MAGIC = "SMN1"
const HEADER_SIZE = 16
const WAY_BITS = 24n
const MAX_WAYS = 2 ** 24
const MAX_NODE = 2 ** 40
const RECORDS_PER_BLOCK = 2048
const MAX_CACHED_BLOCKS = 64
const CHUNK_RECORDS = 1 << 20

export const createNodeTableBuilder = () => {
  const wayIds = []
  const chunks = []
  let chunk = new BigUint64Array(CHUNK_RECORDS)
  let used = 0

  return {
    /** @param {number} wayId @param {number[]} nodes */
    add(wayId, nodes) {
      if (wayIds.length >= MAX_WAYS) {
        throw new Error(`The node table holds ${MAX_WAYS} ways at most`)
      }

      const index = BigInt(wayIds.push(wayId) - 1)

      for (const node of nodes) {
        if (node >= MAX_NODE) throw new Error(`The node ${node} is too large`)

        if (used === CHUNK_RECORDS) {
          chunks.push(chunk)
          chunk = new BigUint64Array(CHUNK_RECORDS)
          used = 0
        }

        chunk[used++] = (BigInt(node) << WAY_BITS) | index
      }
    },

    /** @param {string} file @returns {Promise<{ways: number, records: number}>} */
    async write(file) {
      const records = new BigUint64Array(chunks.length * CHUNK_RECORDS + used)

      chunks.forEach((part, i) => records.set(part, i * CHUNK_RECORDS))
      records.set(chunk.subarray(0, used), chunks.length * CHUNK_RECORDS)
      records.sort()

      const header = Buffer.alloc(HEADER_SIZE)

      header.write(FILE_MAGIC, 0, "ascii")
      header.writeUInt32LE(wayIds.length, 4)
      header.writeBigUInt64LE(BigInt(records.length), 8)

      const handle = await fs.promises.open(file, "w")

      try {
        await handle.write(header)
        await handle.write(new Float64Array(wayIds))
        await handle.write(records)
      } finally {
        await handle.close()
      }

      return {ways: wayIds.length, records: records.length}
    },
  }
}

/**
 * Reads the file by blocks instead of loading it, since a region has
 * millions of records.
 * @param {string} file
 */
export const openNodeTable = async (file) => {
  const handle = await fs.promises.open(file, "r")
  const header = Buffer.alloc(HEADER_SIZE)

  await handle.read(header, 0, HEADER_SIZE, 0)

  if (header.toString("ascii", 0, 4) !== FILE_MAGIC) {
    await handle.close()
    throw new Error(`${file} is not a node table, run prepare again`)
  }

  const wayCount = header.readUInt32LE(4)
  const recordCount = Number(header.readBigUInt64LE(8))
  const wayBytes = Buffer.alloc(wayCount * 8)

  await handle.read(wayBytes, 0, wayBytes.length, HEADER_SIZE)

  const wayIds = new Float64Array(
    wayBytes.buffer,
    wayBytes.byteOffset,
    wayCount
  )
  const recordsOffset = HEADER_SIZE + wayCount * 8
  const blockCount = Math.ceil(recordCount / RECORDS_PER_BLOCK)
  const cache = new Map()

  const readBlock = async (block) => {
    if (cache.has(block)) {
      const cached = cache.get(block)

      cache.delete(block)
      cache.set(block, cached)

      return cached
    }

    const count = Math.min(
      RECORDS_PER_BLOCK,
      recordCount - block * RECORDS_PER_BLOCK
    )
    const bytes = Buffer.alloc(count * 8)

    await handle.read(
      bytes,
      0,
      bytes.length,
      recordsOffset + block * RECORDS_PER_BLOCK * 8
    )

    const records = new BigUint64Array(bytes.buffer, bytes.byteOffset, count)

    cache.set(block, records)

    if (cache.size > MAX_CACHED_BLOCKS) {
      cache.delete(cache.keys().next().value)
    }

    return records
  }

  // The first node of each block, to find the blocks of a node
  const firstNodes = new Float64Array(blockCount)

  for (let block = 0; block < blockCount; block++) {
    const bytes = Buffer.alloc(8)

    await handle.read(
      bytes,
      0,
      8,
      recordsOffset + block * RECORDS_PER_BLOCK * 8
    )
    firstNodes[block] = Number(bytes.readBigUInt64LE(0) >> WAY_BITS)
  }

  const findLastBlock = (node, isInclusive) => {
    let low = 0
    let high = blockCount - 1
    let found = 0

    while (low <= high) {
      const middle = (low + high) >> 1

      if (
        isInclusive ? firstNodes[middle] <= node : firstNodes[middle] < node
      ) {
        found = middle
        low = middle + 1
      } else {
        high = middle - 1
      }
    }

    return found
  }

  const mask = (1n << WAY_BITS) - 1n

  const getWayIndexes = async (node) => {
    const wayIndexes = []

    if (!blockCount) return wayIndexes

    const last = findLastBlock(node, true)

    for (let block = findLastBlock(node, false); block <= last; block++) {
      for (const record of await readBlock(block)) {
        if (Number(record >> WAY_BITS) === node)
          wayIndexes.push(Number(record & mask))
      }
    }

    return wayIndexes
  }

  return {
    /**
     * The way that has both nodes, `previous` first when it has them too.
     * @param {number} from
     * @param {number} to
     * @param {number} [previous]
     * @returns {Promise<number | null>}
     */
    async getWayId(from, to, previous) {
      const fromWays = await getWayIndexes(from)
      const toWays = await getWayIndexes(to)
      const common = fromWays.filter((way) => toWays.includes(way))

      if (!common.length) return null

      const preferred = common.find((way) => wayIds[way] === previous)

      return wayIds[preferred ?? common[0]]
    },

    close: () => handle.close(),
  }
}
