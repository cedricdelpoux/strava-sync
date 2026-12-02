import {beforeEach, expect, test, vi} from "vitest"
import {syncActivities} from "../lib/activities.js"
import {fetchAthlete} from "../lib/athlete.js"
import {createClient} from "../lib/client.js"
import {isRateLimitError} from "../lib/rate-limit.js"
import {syncRoutes} from "../lib/routes.js"
import {createFileStore} from "../lib/store.js"
import {syncStrava} from "../lib/sync.js"

vi.mock("../lib/activities.js", () => ({syncActivities: vi.fn()}))
vi.mock("../lib/athlete.js", () => ({fetchAthlete: vi.fn()}))
vi.mock("../lib/client.js", () => ({createClient: vi.fn()}))
vi.mock("../lib/rate-limit.js", () => ({isRateLimitError: vi.fn()}))
vi.mock("../lib/routes.js", () => ({syncRoutes: vi.fn()}))
vi.mock("../lib/store.js", () => ({createFileStore: vi.fn()}))

const store = {writeAthlete: vi.fn()}
const client = {}

const createOptions = (options = {}) => ({
  stravaClientId: "ID",
  stravaClientSecret: "SECRET",
  stravaToken: "TOKEN",
  storeDir: "/site/.strava",
  logger: {debug: vi.fn(), info: vi.fn(), warn: vi.fn()},
  ...options,
})

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(createClient).mockReturnValue(client)
  vi.mocked(createFileStore).mockReturnValue(store)
  vi.mocked(syncActivities).mockResolvedValue({fetchedCount: 2})
  vi.mocked(syncRoutes).mockResolvedValue({routes: [{}, {}, {}]})
  vi.mocked(fetchAthlete).mockResolvedValue({id: 1})
})

test("syncs the activities and the athlete into the store", async () => {
  const options = createOptions({
    activities: {withLaps: true, after: 10, before: 20},
    athlete: {withKoms: true},
    stopOnRateLimit: true,
  })

  await syncStrava(options)

  expect(createFileStore).toHaveBeenCalledWith({dir: "/site/.strava"})
  expect(createClient).toHaveBeenCalledWith({
    clientId: "ID",
    clientSecret: "SECRET",
    token: "TOKEN",
    waitOnRateLimit: false,
    logger: options.logger,
  })
  expect(syncActivities).toHaveBeenCalledWith({
    client,
    store,
    details: options.activities,
    after: 10,
    before: 20,
    stopOnRateLimit: true,
    logger: options.logger,
  })
  expect(fetchAthlete).toHaveBeenCalledWith({
    client,
    details: {withKoms: true},
  })
  expect(store.writeAthlete).toHaveBeenCalledWith({id: 1})
  expect(syncRoutes).not.toHaveBeenCalled()
  expect(options.logger.info).toHaveBeenCalledWith("2 new activities fetched")
})

test("waits on the rate limit only when asked to", async () => {
  await syncStrava(createOptions({waitOnRateLimit: true}))

  expect(createClient).toHaveBeenCalledWith(
    expect.objectContaining({waitOnRateLimit: true})
  )
})

test("syncs the routes with the withRoutes option", async () => {
  const options = createOptions({
    athlete: {withRoutes: true, withRouteStreams: true},
  })

  await syncStrava(options)

  expect(syncRoutes).toHaveBeenCalledWith({
    client,
    store,
    withRouteStreams: true,
    stopOnRateLimit: undefined,
    logger: options.logger,
  })
  expect(options.logger.info).toHaveBeenCalledWith("3 routes fetched")
})

test.each(["stravaClientId", "stravaClientSecret", "stravaToken"])(
  "warns and syncs nothing without %s",
  async (name) => {
    const options = createOptions({[name]: undefined})

    await syncStrava(options)

    expect(options.logger.warn).toHaveBeenCalledWith(
      `Missing \`${name}\` option, nothing is synced`
    )
    expect(createClient).not.toHaveBeenCalled()
  }
)

test("keeps the stored athlete when a rate limit stops the fetch", async () => {
  const options = createOptions()
  const error = new Error("limit")
  vi.mocked(fetchAthlete).mockRejectedValue(error)
  vi.mocked(isRateLimitError).mockReturnValue(true)

  await syncStrava(options)

  expect(store.writeAthlete).not.toHaveBeenCalled()
  expect(options.logger.warn).toHaveBeenCalledWith(
    "Athlete not fetched, using the stored one"
  )
})

test("throws a rate limit with stopOnRateLimit", async () => {
  const error = new Error("limit")
  vi.mocked(fetchAthlete).mockRejectedValue(error)
  vi.mocked(isRateLimitError).mockReturnValue(true)

  await expect(syncStrava(createOptions({stopOnRateLimit: true}))).rejects.toBe(
    error
  )
})

test("throws the other errors", async () => {
  const error = new Error("network")
  vi.mocked(fetchAthlete).mockRejectedValue(error)
  vi.mocked(isRateLimitError).mockReturnValue(false)

  await expect(syncStrava(createOptions())).rejects.toBe(error)
})
