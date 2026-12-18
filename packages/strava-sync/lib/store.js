import fs from "node:fs/promises"
import path from "node:path"

import {getCoordinates} from "./coordinates.js"

/**
 * @typedef {object} Store
 * @property {() => Promise<any[]>} readActivities
 * @property {(id: string | number) => Promise<any | null>} readActivity
 * @property {(activity: any) => Promise<void>} writeActivity
 * @property {(id: string | number) => Promise<void>} deleteActivity
 * @property {() => Promise<{lastFetch?: number}>} readState
 * @property {(state: any) => Promise<void>} writeState
 * @property {() => Promise<any | null>} readAthlete
 * @property {(athlete: any) => Promise<void>} writeAthlete
 * @property {() => Promise<any[] | null>} readRoutes
 * @property {(routes: any[]) => Promise<void>} writeRoutes
 * @property {(id: string) => Promise<any | null>} readRouteStream
 * @property {(id: string, stream: any) => Promise<void>} writeRouteStream
 */

const readJson = async (file) => {
  let content

  try {
    content = await fs.readFile(file, "utf8")
  } catch (error) {
    if (error.code === "ENOENT") return null

    throw error
  }

  try {
    return JSON.parse(content)
  } catch {
    throw new Error(`${file} is not valid JSON, delete it to fetch it again`)
  }
}

// Written next to the target then renamed, so that an interrupted write
// leaves the previous version behind rather than a truncated file
const writeJson = async (file, content) => {
  const temporaryFile = `${file}.${process.pid}.${Date.now()}.tmp`

  await fs.mkdir(path.dirname(file), {recursive: true})
  await fs.writeFile(temporaryFile, JSON.stringify(content))
  await fs.rename(temporaryFile, file)
}

/**
 * One JSON file per activity without its streams, one file per stream type and
 * activity in `streams/<type>/<id>.json` (`{data}`, `null` data when Strava had
 * none), with `state.json`, `athlete.json`, `routes.json` and
 * `route-streams/<id>.json` next to them. `coordinates` are never stored, they
 * are computed on read. Activities stored with inline `streams` are still read.
 * @param {{dir: string, streams?: string[] | true}} options `streams` lists the
 * stream types to load on read, every type found by default
 * @returns {Store & {dir: string}}
 */
export const createFileStore = ({dir, streams: streamTypes}) => {
  const activitiesDir = path.join(dir, "activities")
  const streamsDir = path.join(dir, "streams")
  const activityFile = (id) => path.join(activitiesDir, `${id}.json`)
  const streamFile = (type, id) => path.join(streamsDir, type, `${id}.json`)
  const routeStreamFile = (id) => path.join(dir, "route-streams", `${id}.json`)

  const listDir = async (folder) => {
    try {
      return await fs.readdir(folder)
    } catch (error) {
      if (error.code === "ENOENT") return []

      throw error
    }
  }

  const listStreamTypes = async () =>
    Array.isArray(streamTypes) ? streamTypes : await listDir(streamsDir)

  const toActivity = async (stored, types) => {
    const activity = {...stored}
    const inline = activity.streams
    const streams = {}

    for (const [type, data] of Object.entries(inline || {})) {
      if (!Array.isArray(streamTypes) || streamTypes.includes(type)) {
        streams[type] = data
      }
    }

    for (const type of types) {
      const stream = await readJson(streamFile(type, activity.id))

      if (stream) streams[type] = stream.data
    }

    delete activity.coordinates
    delete activity.streams

    if (Object.keys(streams).length > 0) activity.streams = streams

    const coordinates = getCoordinates({map: activity.map, streams})

    if (coordinates.length > 0) activity.coordinates = coordinates

    return activity
  }

  return {
    dir,

    async readActivities() {
      const files = await listDir(activitiesDir)
      const types = await listStreamTypes()
      const activities = []

      for (const file of files.filter((name) => name.endsWith(".json"))) {
        const stored = await readJson(path.join(activitiesDir, file))

        if (stored) activities.push(await toActivity(stored, types))
      }

      return activities
    },

    async readActivity(id) {
      const stored = await readJson(activityFile(id))

      return stored ? toActivity(stored, await listStreamTypes()) : null
    },

    async writeActivity(activity) {
      const stored = {...activity}

      delete stored.streams
      delete stored.coordinates

      for (const [type, data] of Object.entries(activity.streams || {})) {
        await writeJson(streamFile(type, activity.id), {data})
      }

      await writeJson(activityFile(activity.id), stored)
    },

    async deleteActivity(id) {
      for (const type of await listDir(streamsDir)) {
        await fs.rm(streamFile(type, id), {force: true})
      }

      await fs.rm(activityFile(id), {force: true})
    },

    async readState() {
      return (await readJson(path.join(dir, "state.json"))) || {}
    },

    writeState: (state) => writeJson(path.join(dir, "state.json"), state),

    readAthlete: () => readJson(path.join(dir, "athlete.json")),

    writeAthlete: (athlete) =>
      writeJson(path.join(dir, "athlete.json"), athlete),

    readRoutes: () => readJson(path.join(dir, "routes.json")),

    writeRoutes: (routes) => writeJson(path.join(dir, "routes.json"), routes),

    readRouteStream: (id) => readJson(routeStreamFile(id)),

    writeRouteStream: (id, stream) => writeJson(routeStreamFile(id), stream),
  }
}
