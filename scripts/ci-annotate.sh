#!/usr/bin/env bash
# Print the failure lines of a log as one GitHub annotation: it shows on the run's page and in
# the public API, where the log itself needs a login. Usage: ci-annotate.sh <log>
set -u
lines=$(sed 's/\x1b\[[0-9;]*m//g' "$1" | grep -nE '✗|FAIL|panicked|not ok|[Ee]rror:' | cut -c1-400 | head -40)
[ -n "$lines" ] || lines=$(tail -20 "$1" | cut -c1-400)
lines=${lines//'%'/'%25'}
lines=${lines//$'\r'/}
echo "::error title=What failed::${lines//$'\n'/%0A}"
