"""Only diagnostic locations leave the API; never request values or local variables."""


def sanitize_event(event, hint=None):
    clean = {
        key: event[key]
        for key in (
            "event_id",
            "timestamp",
            "platform",
            "level",
            "release",
            "environment",
        )
        if key in event
    }
    values = []
    for error in event.get("exception", {}).get("values", []):
        frames = [
            {
                key: frame[key]
                for key in ("filename", "function", "lineno", "in_app")
                if key in frame
            }
            for frame in error.get("stacktrace", {}).get("frames", [])
        ]
        values.append(
            {
                "type": "ApplicationError",
                "value": "Details redacted",
                "stacktrace": {"frames": frames},
            }
        )
    if values:
        clean["exception"] = {"values": values}
    else:
        clean["message"] = "Application diagnostic (details redacted)"
    return clean
