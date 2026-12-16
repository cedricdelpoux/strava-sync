import {describe, expect, it} from "vitest"

import {getActivityImages} from "../lib/images/activities.js"

const block = (size) => {
  const tiles = []
  for (let x = 0; x < size; x++)
    for (let y = 0; y < size; y++) tiles.push({x, y})
  return tiles
}

describe("getActivityImages", () => {
  it("returns the tiles the max square gained", () => {
    const tiles = block(3)

    const [image] = getActivityImages({
      activities: [
        {id: "1", start_date: "2024-01-01", tiles: tiles.slice(0, 5)},
        {id: "2", start_date: "2024-01-02", tiles: tiles.slice(5)},
      ],
      groups: [["2"]],
    })

    expect(image.squareGain).toHaveLength(5)
  })

  it("returns no square gain when the square stays the same", () => {
    const [image] = getActivityImages({
      activities: [
        {id: "1", start_date: "2024-01-01", tiles: block(3)},
        {id: "2", start_date: "2024-01-02", tiles: [{x: 10, y: 10}]},
      ],
      groups: [["2"]],
    })

    expect(image.squareGain).toEqual([])
  })
})
