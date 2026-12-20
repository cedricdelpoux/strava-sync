import {getCoverage, getMonthly} from "./tiles.js"

function getAthleteTiles(tiles, tilesByMonth) {
  const {parts, maxRow, maxColumn} = getCoverage(tiles)

  return {parts, maxRow, maxColumn, monthly: getMonthly(tilesByMonth)}
}

export {getAthleteTiles}
