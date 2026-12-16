import fs from "node:fs/promises"
import path from "node:path"
import {parseArgs} from "node:util"

import {createFileStore} from "strava-sync"

import {consoleLogger} from "./logger.js"
import {matchActivities} from "./run.js"
import {createMatchStore} from "./store.js"

export const USAGE = `Usage: strava-match <command> --engine <name> [options]

Snaps the activities of a strava-sync store onto the OpenStreetMap network.

Commands:
  prepare   Builds the data of an engine from OpenStreetMap files (needs osmium)
  match     Matches the activities and writes the result to a JSON file, an
            object of activity id to GeoJSON FeatureCollection

Common options:
  --engine <name>   The engine, loaded from the strava-match-<name> package
  --dir <path>      The engine data, .strava-match-<engine> by default
  --help            Show this message

prepare options:
  --pbf <path>      An .osm.pbf file, repeat it for several
  --bbox <w,s,e,n>  Keeps only this area, like -2.0,42.3,4.0,45.0

match options:
  --store <path>    strava-sync store, .strava by default
  --cache <path>    Where the result is kept between runs, .strava-match by default
  --out <path>      Output file, matched.json by default
  --max-distance-from-gps <m>
                    The distance from the GPS that is a bad match, 25 by default
  --min-fallback-length <m>
                    The shortest stretch replaced by the GPS, 100 by default
  --min-out-and-back-length <m>
                    The shortest out and back the GPS has to enter, 10 by default

Any other option is passed to the engine in camelCase (--url becomes {url}),
see the documentation of the engine.
`

const KNOWN_OPTIONS = {
  engine: {type: "string"},
  dir: {type: "string"},
  pbf: {type: "string", multiple: true},
  bbox: {type: "string"},
  store: {type: "string", default: ".strava"},
  cache: {type: "string", default: ".strava-match"},
  out: {type: "string", default: "matched.json"},
  "max-distance-from-gps": {type: "string"},
  "min-fallback-length": {type: "string"},
  "min-out-and-back-length": {type: "string"},
  help: {type: "boolean"},
}

const parseNumber = (value) => (value === undefined ? undefined : Number(value))

const toCamelCase = (name) =>
  name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())

// A negative number is a value, like in `--bbox -2.0,42.3,4.0,45.0`, not a flag
const joinNegativeValues = (argv) =>
  argv.reduce((args, arg, i) => {
    if (/^-[\d.]/.test(arg) && /^--[^=]+$/.test(argv[i - 1] || "")) {
      args[args.length - 1] += `=${arg}`
    } else {
      args.push(arg)
    }

    return args
  }, [])

// The flags the core does not know are the options of the engine
const parseCliArgs = (argv) => {
  const {values, tokens} = parseArgs({
    args: joinNegativeValues(argv),
    options: KNOWN_OPTIONS,
    strict: false,
    tokens: true,
  })
  const engineOptions = {}

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]

    if (token.kind === "positional") {
      throw new Error(`Unexpected argument ${token.value}, run with --help`)
    }

    if (token.kind !== "option") continue

    if (token.name in KNOWN_OPTIONS) {
      if (
        KNOWN_OPTIONS[token.name].type === "string" &&
        token.value === undefined
      ) {
        throw new Error(`--${token.name} needs a value`)
      }
    } else if (
      token.value === undefined &&
      tokens[i + 1]?.kind === "positional"
    ) {
      // The value of an unknown flag is the word after it
      engineOptions[toCamelCase(token.name)] = tokens[++i].value
    } else {
      engineOptions[toCamelCase(token.name)] = token.value ?? true
    }
  }

  return {values, engineOptions}
}

const loadEngineModule = async (name) => {
  try {
    return await import(`strava-match-${name}`)
  } catch (error) {
    if (
      error.code === "ERR_MODULE_NOT_FOUND" &&
      error.message.includes(`strava-match-${name}`)
    ) {
      throw new Error(
        `The engine strava-match-${name} is not installed, run \`npm install strava-match-${name}\``,
        {cause: error}
      )
    }

    throw error
  }
}

const parseBbox = (value) => {
  const bbox = value.split(",").map(Number)

  if (bbox.length !== 4 || bbox.some(Number.isNaN)) {
    throw new Error("--bbox needs four numbers: west,south,east,north")
  }

  return bbox
}

export const runCli = async (argv, {logger = consoleLogger} = {}) => {
  const [command, ...rest] = argv

  if (!command || command === "--help" || rest.includes("--help")) {
    return console.log(USAGE)
  }

  if (command !== "prepare" && command !== "match") {
    throw new Error(`Unknown command ${command}, run with --help`)
  }

  const {values, engineOptions} = parseCliArgs(rest)

  if (!values.engine) throw new Error("--engine is required")

  const engineModule = await loadEngineModule(values.engine)
  const dir = path.resolve(values.dir || `.strava-match-${values.engine}`)

  if (command === "prepare") {
    if (!values.pbf?.length) throw new Error("--pbf is required")

    await engineModule.prepare({
      pbf: values.pbf,
      bbox: values.bbox ? parseBbox(values.bbox) : undefined,
      dir,
      logger,
      ...engineOptions,
    })
    logger.info(`Data written to ${dir}`)

    return
  }

  const activities = await createFileStore({
    dir: path.resolve(values.store),
  }).readActivities()
  const engine = await engineModule.createEngine({
    dir,
    logger,
    ...engineOptions,
  })

  try {
    const {results} = await matchActivities({
      activities,
      engine,
      store: createMatchStore({dir: path.resolve(values.cache)}),
      maxDistanceFromGps: parseNumber(values["max-distance-from-gps"]),
      minFallbackLength: parseNumber(values["min-fallback-length"]),
      minOutAndBackLength: parseNumber(values["min-out-and-back-length"]),
      logger,
    })

    await fs.mkdir(path.dirname(path.resolve(values.out)), {recursive: true})
    await fs.writeFile(values.out, JSON.stringify(Object.fromEntries(results)))
    logger.info(`${values.out} written`)
  } finally {
    await engine.close()
  }
}
