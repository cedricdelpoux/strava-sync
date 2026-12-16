/**
 * Decodes an encoded polyline with 6 decimals, the shape of Valhalla.
 * @returns {number[][]} `[lng, lat]` points
 */
export const decodePolyline = (encoded) => {
  const points = []
  let index = 0
  let lat = 0
  let lng = 0

  const readValue = () => {
    let result = 0
    let shift = 0
    let byte

    do {
      byte = encoded.charCodeAt(index++) - 63
      result |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20)

    return result & 1 ? ~(result >> 1) : result >> 1
  }

  while (index < encoded.length) {
    lat += readValue()
    lng += readValue()
    points.push([lng / 1e6, lat / 1e6])
  }

  return points
}
