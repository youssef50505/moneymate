"""Text helpers shared by the list endpoints."""


def like_pattern(value: str) -> str:
    """A contains-pattern for LIKE/ILIKE that treats the user's text literally.

    ``%`` and ``_`` are wildcards in SQL, so searching for ``50%`` would otherwise
    match every row. They are escaped here, and every query that uses this helper
    passes ``escape="\\"`` so the database reads them as ordinary characters.
    """
    escaped = value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"
