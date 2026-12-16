import {describe, expect, it} from "vitest"

import entry, {getMatchNodeId} from ".."

describe("getMatchNodeId", () => {
  it("derives the node id from the activity id", () => {
    expect(getMatchNodeId("12345")).toBe("match-12345")
    expect(entry.getMatchNodeId("1")).toBe("match-1")
  })
})
