import sys
import tarfile
from pathlib import PurePosixPath

seen = set()
with tarfile.open(sys.argv[1], "r:gz") as archive:
    for member in archive:
        path = PurePosixPath(member.name)
        if (path.is_absolute() or ".." in path.parts or path in seen
                or any(part.startswith(".env") for part in path.parts)
                or not (member.isdir() or member.isfile())
                or member.mode & 0o7000):
            sys.exit("Unsafe archive entry")
        seen.add(path)
    for name in ("server.js", ".next/BUILD_ID", ".next/static", "public", "node_modules/next"):
        if PurePosixPath(name) not in seen:
            sys.exit("Incomplete standalone archive")
