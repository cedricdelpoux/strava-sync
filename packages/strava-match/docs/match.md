# Match

A GPS track is noisy, and drawn as it is it runs beside the roads, cuts the
corners and spikes into the fields. `strava-match` snaps each activity onto
the OpenStreetMap network and gives one continuous line, in which every
stretch says whether it was matched, and on what kind of way.

## Pipeline

For each activity with a track, `matchActivity` runs these steps. Nothing
depends on time, since the Strava exports do not always have a `time` stream.

1. **Clean the GPS spikes**, from the geometry only (`cleanSpikes`). A group
   of 1 to 8 consecutive points is removed, until nothing changes, when all
   of these hold:
   - its longest leg, from the previous kept point into the group or out of
     it, is longer than 30 m and than 3 times the median spacing over 10
     points on each side;
   - the chord between the neighbours of the group is under 0.7 times that
     leg;
   - the angle at the farthest point of the group is under 40 degrees;
   - the `distance` stream jumps over the group by at least 0.7 times the
     geometric path.

   Without a `distance` stream nothing is removed. A slow and irregular but
   genuine bend has short legs, so it is kept.

2. **Match with the engine**, on the cleaned points: the bicycle profile for
   the sport types containing `Ride`, the pedestrian one for everything
   else. The engine data has no sidewalk, see [Data](#data). Each matched edge
   gets its `kind` and `isPrivate` from the tags of its way
   (`getTrailKind`), read in the `ways.json` of the engine data.

3. **Trim the out-and-backs to the GPS reach** (`trimOutAndBacks`), on the
   original GPS. A matcher draws a spur where the GPS only brushed the
   junction, but you do ride out and back on purpose, for instance to collect
   squares, and then the out-and-back has to stay. An out-and-back is a run of
   edges going out and coming back over the same way, or a parallel way within
   10 m, back at the junction within 15 m, with at most two short tip edges
   of 20 m in total. The GPS points within 25 m of the outbound line are
   projected on it, using only the passes of at most 3 points apart that touch
   the first 30 m of the junction. The deepest projection is the GPS reach:
   - within 10 m of the tip, the out-and-back is kept whole;
   - under `minOutAndBackLength` (10 m), the whole out-and-back is dropped;
   - else it is cut so that it turns around at that depth.

   Out-and-backs under 5 m are left alone.

4. **Fall back to the GPS** where the match is unreliable
   (`fallBackToGps`). The cleaned GPS replaces the unmatched points, the
   breaks of the matched path (a gap of more than 0.5 m between two edges), and
   the stretches where the matched path stays more than
   `maxDistanceFromGps` (25 m) from the GPS for more than `minFallbackLength`
   (100 m). Runs closer than 30 m are merged, and a run is kept only if it has
   an unmatched point or a break, or is longer than `minFallbackLength`. Each
   GPS piece is joined to the matched path at both ends, so there is no gap.

5. **Match the GPS stretches again** (`rematchGpsPieces`). For every `gps`
   piece, whatever the activity, the engine is called a second time with the
   cleaned points of the stretch plus a margin of 100 m (`REMATCH_MARGIN`,
   along the GPS, cut at the ends of the activity) on each side, so the
   engine sees where the path comes from and where it goes, and
   `noisy: true` (see [Engine](engine.md)). Its out-and-backs are trimmed like
   in step 3. Only the middle part is judged, the margins are not. The new path replaces the GPS piece only if all of these hold,
   else the piece stays the GPS:
   - no point of the stretch is unmatched (the margins do not count), and the part
     of the new path that replaces the stretch has no break (a gap of more
     than 0.5 m between two edges);
   - that part, with its joins to the stretch junctions, stays
     within `maxDistanceFromGps` (25 m) of the GPS of the stretch itself
     everywhere, checked every
     5 m;
   - its length is between 0.8 and 1.2 times the length of
     the GPS piece it replaces.

   The new path is cut at the projections on it of the two junction points of
   the stretch (the ends of the neighbouring pieces), and those two points
   are put back at its ends, so it joins both sides with no gap, as a GPS
   piece does. A stretch at the start or the end of the activity is cut at
   the end of the new path. An engine error keeps the GPS piece, logs a
   warning and does not fail the activity. The number of stretches tried,
   accepted and rejected, with the reason, is logged per activity.

6. **Output**: one ordered FeatureCollection of LineStrings. Neighbours with
   the same properties are merged, and every piece starts where the previous
   one ends, so the pieces concatenated are one continuous line.

## Result

| Property              | Value                                                                                |
| --------------------- | ------------------------------------------------------------------------------------ |
| `source`              | `matched` or `gps`                                                                   |
| `kind` (matched)      | `road`, `unclassified`, `track`, `track_good`, `track_rough`, `path` or `cycle`      |
| `isPrivate` (matched) | `true` for a way with `access` set to `private` or `no`, unless bicycles are allowed |

A `gps` piece has no other property. There is no other property on any piece.

The kinds are the ones of `getTrailKind`, with the rules of the
stravart site trails: an unpaved road is a `track`,
`highway=cycleway` or `bicycle=designated` is a `cycle`, a `highway=track` is
`track_good` with `tracktype=grade1` or a paved surface and `track_rough`
with `grade4` or `grade5`, footways, paths, bridleways and steps are a `path`,
and the other ways are a `road`, or an `unclassified` one for
`highway=unclassified`.

## Data

The engine data is built by `prepare` from OpenStreetMap files (`.osm.pbf`,
for instance from [Geofabrik](https://download.geofabrik.de/)), with
`prepareOsm`:

1. the files are merged when there are several, and cut to the `bbox` when
   there is one (`osmium merge`, `osmium extract`);
2. only the ways with a `highway` tag are kept (`osmium tags-filter`);
3. the ways with `footway=sidewalk` are removed (`osmium removeid`). Sidewalks
   are separate ways a few meters from the road, which is the order of the GPS
   noise, so the matcher would hop between them and draw lines beside the road;
4. the tags `getTrailKind` needs are written to `ways.json` (`osmium cat`).

It requires `osmium` on the machine. It writes `network.osm.pbf` and
`ways.json` in the data folder, and returns `{pbf}` for the engine to build
its own data from.

`ways.json` is compact, since a large area has millions of ways:

```json
{
  "version": 1,
  "tags": [
    ["residential", "", "", "", ""],
    ["track", "grade1", "asphalt", "", ""]
  ],
  "ways": [200, 0, 202, 1]
}
```

`tags` lists each distinct `[highway, tracktype, surface, bicycle, access]`
once, with `""` for a missing tag. `ways` is a flat list of pairs, a way id
then the index of its tags.

## Store

`createMatchStore({dir})` keeps `results.json` and `state.json` in `dir`
(`.strava-match`). The state holds a digest of what every result depends on,
the code of the pipeline (second pass included), the thresholds and the `ways.json` of the engine, and
a hash of the track and the sport of each activity. An activity is sent to the
engine only when it is not in the store or when its track changed, and
everything is matched again when the digest changes. An activity the engine
fails on is not stored, and is tried again on the next run.
