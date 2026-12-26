#!/bin/sh
# Takes the place of programs that have no use inside a sandbox.
echo "${0##*/}: blocked. The sandbox has no network, and your code can only use its own folder." >&2
exit 126
