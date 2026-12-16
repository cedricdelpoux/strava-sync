# Match

`gatsby-strava-match` snaps the `StravaActivity` nodes of `gatsby-source-strava`
onto the OpenStreetMap network with [strava-match](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-match),
read its documentation for the pipeline, the thresholds and the pieces.

## Schema

```graphql
type StravaMatch implements Node @dontInfer {
  activityId: String!
  geojson: JSON!
}

extend type StravaActivity {
  match: StravaMatch
}
```

The type is declared whatever the activities, so a query works before the
first match. `match` is a resolver, it needs no field on the node of the
activity, and it is `null` for an activity that was not matched: filtered out,
without a track, a virtual ride, or one the engine failed on.

The id of a node is `match-<activity id>`, `getMatchNodeId(activityId)` of the
package gives it, for reading a node from your own `gatsby-node.js`:

```js
const {getMatchNodeId} = require("gatsby-strava-match")

const matchNode = getNode(getMatchNodeId(activityNode.id))
```

## Build

The nodes are created in `onPostBootstrap`, and again in `onCreateNode` for the
activities that `gatsby develop` refetches. Every `StravaActivity` node goes to
`strava-match`, which sends the engine only the activities missing from its
store, or whose track changed. The nodes of activities that are not in the
result any more are deleted.

## Engines

`engine` names the package `strava-match-<engine>`, loaded with `import()`.
When it is not installed, the build stops with the `npm install` command to
run. The engines are optional peer dependencies, install the one you use.
