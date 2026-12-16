const isLocalHost = (host) =>
  ["localhost", "127.0.0.1", "[::1]"].includes(host) ||
  host.endsWith(".localhost")

/**
 * Sends the requests to a Valhalla server, which has to run on this machine:
 * a GPS trace never goes to someone else's server.
 */
export const createHttpSender = (url) => {
  let base

  try {
    base = new URL(url)
  } catch (error) {
    throw new Error(`The Valhalla url ${url} is not a valid URL`, {
      cause: error,
    })
  }

  if (!/^https?:$/.test(base.protocol) || !isLocalHost(base.hostname)) {
    throw new Error(
      `The Valhalla url ${url} is refused: GPS traces never leave your machine, so the server has to run on localhost`
    )
  }

  const endpoint = `${base.origin}${base.pathname.replace(/\/$/, "")}/trace_attributes`

  return {
    send: async (request) => {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify(request),
      })
      const text = await response.text()

      if (!response.ok) {
        throw new Error(
          `Valhalla answered ${response.status}: ${text.slice(0, 300)}`
        )
      }

      return JSON.parse(text)
    },
    close: () => {},
  }
}
