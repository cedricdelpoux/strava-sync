import {createRequire} from "node:module"
import path from "node:path"

export const PROFILES = ["foot", "bicycle"]

// The package ships its binaries and Lua profiles, found from where it resolves
const root = () =>
  path.dirname(
    createRequire(import.meta.url).resolve("@project-osrm/osrm/package.json")
  )

export const getBinary = (name) =>
  path.join(root(), "lib", "binding_napi_v8", name)

export const getLuaProfile = (profile) =>
  path.join(root(), "profiles", `${profile}.lua`)
