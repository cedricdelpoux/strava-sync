import "mapbox-gl/dist/mapbox-gl.css"

import {BAR_HEIGHT, Stat, TopBar} from "../components/top-bar"
import React, {useMemo, useState} from "react"
import {distinctTiles, tilesToOutline} from "../../../utils/tiles"

import {Activities} from "../components/map-activities"
import MapGL from "@urbica/react-map-gl"
import {PALETTE} from "../colors"
import {TilePopup} from "../components/tile-popup"
import {Tiles} from "../components/map-tiles"
import {createTileIndex} from "../tile-activities"
import {graphql} from "gatsby"

const Map = ({
  data: {
    stravaAthlete: {
      tiles: {parts, maxRow: row, maxColumn: column},
    },
    stravaActivities: {nodes: activities, totalCount},
  },
}) => {
  const [viewState, setViewState] = useState({
    zoom: 7,
    longitude: 1.183142,
    latitude: 43.708,
  })
  const [settings, setSettings] = useState({
    outlined: false,
    square: true,
    maxCluster: true,
    otherClusters: true,
    lines: true,
    activities: true,
  })
  const [selectedTile, setSelectedTile] = useState(null)
  const [isMapLoaded, setIsMapLoaded] = useState(false)

  const palette = PALETTE
  const handleSettingsChange = (patch) =>
    setSettings((current) => ({...current, ...patch}))
  const kilometers = useMemo(
    () =>
      Math.round(
        activities.reduce((total, {distance}) => total + distance, 0) / 1000
      ),
    [activities]
  )
  const tilesCount =
    parts.maxSquare.tiles.length +
    parts.maxCluster.tiles.length +
    parts.otherClusters.tiles.length +
    parts.rest.tiles.length

  const findActivities = useMemo(
    () => createTileIndex(activities),
    [activities]
  )
  const tileActivities = useMemo(
    () => (selectedTile ? findActivities(selectedTile) : []),
    [selectedTile, findActivities]
  )
  const activitiesWithNewTiles = useMemo(
    () => activities.filter((activity) => activity.tiles.length > 0),
    [activities]
  )
  const allTiles = useMemo(
    () => [
      ...parts.maxSquare.tiles,
      ...parts.maxCluster.tiles,
      ...parts.otherClusters.tiles,
      ...parts.rest.tiles,
    ],
    [parts]
  )
  const squareTiles = settings.square ? parts.maxSquare.tiles : []
  const maxClusterTiles = settings.maxCluster ? parts.maxCluster.tiles : []
  const clusterTiles = settings.otherClusters ? parts.otherClusters.tiles : []
  const restTiles = useMemo(
    () =>
      allTiles.filter(
        distinctTiles([...squareTiles, ...maxClusterTiles, ...clusterTiles])
      ),
    [allTiles, squareTiles, maxClusterTiles, clusterTiles]
  )
  const isDefaultSplit =
    settings.square && settings.maxCluster && settings.otherClusters
  const outlineOf = (part, tiles) => {
    if (!settings.outlined) return undefined

    return isDefaultSplit ? parts[part].outline : tilesToOutline(tiles)
  }
  const squareOutline = outlineOf("square", squareTiles)
  const maxClusterOutline = outlineOf("maxCluster", maxClusterTiles)
  const clusterOutline = outlineOf("otherClusters", clusterTiles)
  const restOutline = outlineOf("rest", restTiles)

  return (
    <div style={{display: "flex", flexDirection: "column", height: "100vh"}}>
      <TopBar settings={settings} onSettingsChange={handleSettingsChange}>
        <Stat value={totalCount} label="activities" />
        <Stat value={`${kilometers}km`} label="ridden" />
        <Stat color={palette.tile.color} value={tilesCount} label="tiles" />
        <Stat
          color={palette.maxCluster.color}
          value={parts.maxCluster.size}
          label="max cluster"
        />
        <Stat
          color={palette.otherClusters.color}
          value={parts.otherClusters.tiles.length}
          label="cluster"
        />
        <Stat
          color={palette.maxSquare.color}
          value={`${parts.maxSquare.size} × ${parts.maxSquare.size}`}
          label="max square"
        />
        <Stat color={palette.maxRow.color} value={row.size} label="max row" />
        <Stat
          color={palette.maxColumn.color}
          value={column.size}
          label="max column"
        />
      </TopBar>
      <MapGL
        style={{width: "100vw", height: `calc(100vh - ${BAR_HEIGHT}px)`}}
        accessToken={process.env.GATSBY_MAPBOX_TOKEN}
        mapStyle="mapbox://styles/xuopled/cmlopmwg2009x01skbjqg7urz"
        latitude={viewState.latitude}
        longitude={viewState.longitude}
        zoom={viewState.zoom}
        onViewportChange={setViewState}
        onLoad={() => setIsMapLoaded(true)}
      >
        {isMapLoaded && (
          <>
            {settings.square && (
              <Tiles
                id="square"
                tiles={parts.maxSquare.tiles}
                outline={squareOutline}
                onTileClick={setSelectedTile}
                color={palette.maxSquare.color}
                fillOpacity={palette.maxSquare.fillOpacity}
                borderOpacity={palette.maxSquare.borderOpacity}
              />
            )}
            <Tiles
              id="maxCluster"
              tiles={maxClusterTiles}
              outline={maxClusterOutline}
              onTileClick={setSelectedTile}
              {...palette.maxCluster}
            />
            <Tiles
              id="cluster"
              tiles={clusterTiles}
              outline={clusterOutline}
              onTileClick={setSelectedTile}
              {...palette.otherClusters}
            />
            <Tiles
              id="tiles"
              tiles={restTiles}
              outline={restOutline}
              onTileClick={setSelectedTile}
              {...palette.tile}
            />
            {settings.square && (
              <Tiles
                id="squareBorder"
                tiles={[parts.maxSquare.border]}
                color={palette.maxSquare.color}
                fillOpacity={0}
                borderOpacity={palette.maxSquare.outlineOpacity}
                borderWidth={palette.maxSquare.outlineWidth}
              />
            )}
            {settings.activities && (
              <Activities
                id="activites"
                activities={activitiesWithNewTiles}
                color={palette.activity}
              />
            )}
            {settings.lines && (
              <>
                <Tiles
                  id="row"
                  tiles={[row.border]}
                  color={palette.maxRow.color}
                  fillOpacity={palette.maxRow.fillOpacity}
                  borderOpacity={palette.maxRow.borderOpacity}
                />
                <Tiles
                  id="column"
                  tiles={[column.border]}
                  color={palette.maxColumn.color}
                  fillOpacity={palette.maxColumn.fillOpacity}
                  borderOpacity={palette.maxColumn.borderOpacity}
                />
              </>
            )}
            <TilePopup
              tile={selectedTile}
              activities={tileActivities}
              onClose={() => setSelectedTile(null)}
            />
          </>
        )}
      </MapGL>
    </div>
  )
}

export default Map

export const pageQuery = graphql`
  query IndexMap {
    stravaAthlete {
      tiles {
        parts {
          maxSquare {
            size
            border {
              x
              y
              size
            }
            tiles {
              x
              y
            }
            outline
          }
          maxCluster {
            size
            tiles {
              x
              y
            }
            outline
          }
          otherClusters {
            tiles {
              x
              y
            }
            outline
          }
          rest {
            tiles {
              x
              y
            }
            outline
          }
        }
        maxRow {
          size
          border {
            x
            y
            width
            height
          }
        }
        maxColumn {
          size
          border {
            x
            y
            width
            height
          }
        }
      }
    }
    stravaActivities: allStravaActivity(
      sort: {start_date: DESC}
      filter: {coordinates: {ne: null}}
    ) {
      totalCount
      nodes {
        id
        name
        distance
        start_date
        coordinates
        tiles {
          x
          y
        }
      }
    }
  }
`
