#!/bin/sh
# Stops the container if API_URL is missing or wrong.
address='^http://[A-Za-z0-9.-]+(:[1-9][0-9]{0,4})?$'
port=${API_URL##*:}
# grep checks each line, so a line break becomes a space, which isn't valid.
if ! printf '%s' "$API_URL" | tr '\n' ' ' | grep -Eq "$address" || [ "$port" -gt 65535 ] 2>/dev/null; then
    echo "API_URL is \"$API_URL\". It must be the http:// address of the API, without a path or a final slash, for example http://api:8080." >&2
    exit 1
fi
