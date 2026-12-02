const EMBED_SCRIPT_URL = "https://strava-embeds.com/embed.js"

/**
 * Loads the official Strava embed script when the page has a placeholder.
 * It is safe to call again on every client side navigation.
 */
export const loadStravaEmbeds = () => {
  if (!document.querySelector(".strava-embed-placeholder")) {
    return
  }

  const bootstrap = /** @type {any} */ (window).__STRAVA_EMBED_BOOTSTRAP__

  // The script turns the placeholders into iframes when it loads, and
  // exposes the same function to do it again on a page it did not load with
  if (bootstrap) {
    bootstrap()
  } else if (!document.querySelector(`script[src="${EMBED_SCRIPT_URL}"]`)) {
    const script = document.createElement("script")

    script.src = EMBED_SCRIPT_URL
    script.async = true
    document.head.appendChild(script)
  }
}
