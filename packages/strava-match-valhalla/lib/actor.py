"""Runs pyvalhalla for strava-match-valhalla.

  actor.py info <tile_dir>   prints {"home", "config"}, the folder of the
                             Valhalla tools and the default configuration
  actor.py serve <config>    answers the JSON requests of stdin, one per line,
                             on stdout, until stdin closes
"""

import json
import os
import sys

# same value as MISSING_MODULE_EXIT in python.js
MISSING_MODULE_EXIT = 3


def main():
    try:
        import valhalla
        from valhalla.config import get_config
    except ImportError as error:
        print(error, file=sys.stderr)
        return MISSING_MODULE_EXIT

    if sys.argv[1] == "info":
        config = get_config(tile_extract="", tile_dir=sys.argv[2])
        home = os.path.dirname(valhalla.__file__)
        print(json.dumps({"home": home, "config": config}))
        return 0

    # Valhalla may print on stdout, the protocol keeps its own copy of it
    protocol = os.fdopen(os.dup(1), "w")
    os.dup2(2, 1)

    def send(message):
        protocol.write(json.dumps(message) + "\n")
        protocol.flush()

    try:
        actor = valhalla.Actor(sys.argv[2])
    except Exception as error:
        send({"fatal": str(error)})
        return 1

    send({"ready": True})

    for line in sys.stdin:
        if not line.strip():
            continue

        message = json.loads(line)

        try:
            result = actor.trace_attributes(message["request"])
            if isinstance(result, str):
                result = json.loads(result)

            send({"id": message["id"], "result": result})
        except Exception as error:
            send({"id": message["id"], "error": str(error)})

    return 0


sys.exit(main())
