"""Prepare a candidate env without reserializing credentials. Check volume identity before activation."""
import json
import re
import sys
from pathlib import Path


def candidate(source, target, images):
    data = source.read_bytes()
    for key, image in zip(("APP_IMAGE", "OPS_IMAGE", "CHECKER_IMAGE"), images, strict=True):
        pattern = rb"(?m)^" + key.encode() + rb"=[^\r\n]*"
        data, count = re.subn(pattern, lambda _: key.encode() + b"=" + image.encode(), data)
        if count != 1:
            raise ValueError(f"Expected exactly one existing {key} setting")
    target.write_bytes(data)
    target.chmod(0o600)


def storage_identity(model):
    return {
        "project": model["name"],
        "volumes": model["volumes"],
        "mounts": {name: sorted((m["type"], m["source"], m["target"]) for m in service.get("volumes", []))
                   for name, service in model["services"].items() if service.get("volumes")},
    }


if __name__ == "__main__":
    if sys.argv[1] == "env":
        candidate(Path(sys.argv[2]), Path(sys.argv[3]), sys.argv[4:])
    elif sys.argv[1] == "storage":
        print(json.dumps(storage_identity(json.load(sys.stdin)), sort_keys=True))
    else:
        sys.exit(2)
