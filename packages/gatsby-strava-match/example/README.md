# `gatsby-strava-match` example

One activity of your Strava history, snapped onto the roads and paths it really
used: each piece of the matched line is drawn in the colour of its `kind`
(`road`, `track`, `path`, `cycle`...), and the stretches where the GPS is drawn
instead are red. A list gives the number of pieces and the kilometres of each.

1. Install deps

```
npm install
```

2. Put `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` and `STRAVA_TOKEN` in a
   `.env` file. `npm run strava-token` generates the token.

3. Prepare the data of the engine, once. The plugin uses
   `strava-match-valhalla` by default, see its
   [README](../../strava-match-valhalla/README.md) for what it needs (osmium
   and pyvalhalla).

```
npx strava-match prepare --engine valhalla --pbf area.osm.pbf --dir .strava-match-valhalla
```

4. Tell the example where the engine is, in the `.env` file. They are the
   `engineOptions` of the plugin, all of them optional.

```
# The data built by `prepare`, .strava-match-valhalla by default
STRAVA_MATCH_DIR=/path/to/valhalla-data
# The Python with pyvalhalla, python3 by default
STRAVA_MATCH_PYTHON=/path/to/venv/bin/python
# Or a Valhalla server running on this machine, instead of Python
STRAVA_MATCH_URL=http://localhost:8002
```

5. List in `MATCHED_ACTIVITIES`, in the `.env` file, the ids of the activities
   to match. They are fetched with their `latlng` and `distance` streams, and
   `npm run sync-activities` fetches them for those already in the `.strava`
   store. The page shows the first one.

```
MATCHED_ACTIVITIES=9374311551,11488068367
```

6. Launch dev env

```
npm run dev
```
