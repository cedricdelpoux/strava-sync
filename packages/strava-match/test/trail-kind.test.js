import {describe, expect, it} from "vitest"

import {getTrailKind} from "../index.js"

describe("getTrailKind", () => {
  it.each([
    [{highway: "residential"}, "road"],
    [{highway: "service", surface: "asphalt"}, "road"],
    [{highway: "tertiary"}, "road"],
    [{highway: "unclassified"}, "unclassified"],
    [{highway: "secondary"}, "road"],
    [{highway: "unclassified", surface: "gravel"}, "track"],
    [{highway: "residential", surface: "dirt"}, "track"],
    [{highway: "track"}, "track"],
    [{highway: "track", tracktype: "grade2"}, "track"],
    [{highway: "track", tracktype: "grade1"}, "track_good"],
    [{highway: "track", surface: "asphalt"}, "track_good"],
    [{highway: "track", tracktype: "grade4"}, "track_rough"],
    [{highway: "track", tracktype: "grade5"}, "track_rough"],
    [{highway: "path"}, "path"],
    [{highway: "footway"}, "path"],
    [{highway: "bridleway"}, "path"],
    [{highway: "steps"}, "path"],
    [{highway: "cycleway"}, "cycle"],
    [{highway: "path", bicycle: "designated"}, "cycle"],
    [{highway: "track", bicycle: "designated", tracktype: "grade1"}, "cycle"],
  ])("classifies %j as %s", (tags, kind) => {
    expect(getTrailKind(tags).kind).toBe(kind)
  })

  it("flags the private ways unless bicycles are allowed", () => {
    expect(
      getTrailKind({highway: "service", access: "private"}).isPrivate
    ).toBe(true)
    expect(getTrailKind({highway: "service", access: "no"}).isPrivate).toBe(
      true
    )
    expect(
      getTrailKind({highway: "service", access: "no", bicycle: "yes"}).isPrivate
    ).toBe(false)
    expect(getTrailKind({highway: "service", access: "yes"}).isPrivate).toBe(
      false
    )
    expect(getTrailKind({highway: "service"}).isPrivate).toBe(false)
    expect(getTrailKind()).toEqual({kind: "road", isPrivate: false})
  })
})
