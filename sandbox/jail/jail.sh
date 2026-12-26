#!/bin/bash
# Runs a program as the unprivileged user, with a file system, process list and
# network of its own. It sees its folder, /tmp and the read-only toolchains.
#
#   jail.sh run  <folder> NAME=value... program args...
#   jail.sh live <folder> NAME=value... program args...
#
# "live" also connects port 3000 inside to a socket in /run/bridge, because the
# program has no network that the outside could reach.
#
# Runs as root. The user's variables must therefore stay arguments until root is
# dropped: LD_PRELOAD or BASH_ENV would otherwise load their code as root.
set -euo pipefail
mode=$1 folder=$2
shift 2

# Downloading, inspecting the network, and administration.
BLOCKED=(
  curl wget nc ncat netcat nc.openbsd nc.traditional socat telnet ftp ssh scp sftp ssh-keygen rsync
  npm npx pnpm yarn corepack pip pip3 uv gem bundle cargo apt apt-get apt-cache dpkg snap
  ip ifconfig ss netstat route arp ping tracepath traceroute dig host nslookup resolvectl tcpdump
  sudo su doas pkexec mount umount chroot unshare nsenter bwrap capsh
  systemctl journalctl dmesg lsblk lsof fdisk blkid sysctl useradd usermod passwd login
)

args=(
  --die-with-parent --unshare-pid --unshare-net --unshare-ipc --unshare-uts --hostname sandbox
  # Only what it takes to become the unprivileged user, below.
  --cap-drop ALL --cap-add CAP_SETUID --cap-add CAP_SETGID --cap-add CAP_SETPCAP
  # Parents of what is mounted below. Without these, only root could pass through them.
  --dir /usr --dir /opt --dir /opt/jail --dir /etc --dir /run --dir "${folder%/*}/"
  --symlink usr/bin /bin --symlink usr/sbin /sbin --symlink usr/lib /lib --symlink usr/lib64 /lib64
  --proc /proc --ro-bind /dev/null /proc/cmdline
  --dev /dev --perms 1777 --size 67108864 --tmpfs /dev/shm
  --perms 1777 --size 268435456 --tmpfs /tmp
  --ro-bind /opt/jail/etc/passwd /etc/passwd
  --ro-bind /opt/jail/etc/group /etc/group
  --ro-bind /opt/jail/etc/hosts /etc/hosts
  --ro-bind /opt/jail/etc/nsswitch.conf /etc/nsswitch.conf
)
for path in /usr/* /opt/{toolchain,terminal} /opt/jail/bridge.mjs; do
  if [ -e "$path" ]; then args+=(--ro-bind "$path" "$path"); fi
done
# Settings that the toolchains read. The rest of /etc does not exist inside.
for path in /etc/{alternatives,php,ssl,ld.so.cache,localtime} /etc/java-* /etc/python3*; do
  if [ -e "$path" ]; then args+=(--ro-bind "$path" "$path"); fi
done
# Folders that may be written, if this image has them.
for path in /opt/go-cache /tmp/runner "$folder"; do
  if [ -e "$path" ]; then args+=(--bind "$path" "$path"); fi
done

declare -A masked
for name in "${BLOCKED[@]}"; do
  for dir in /usr/local/bin /usr/local/sbin /usr/bin /usr/sbin; do
    [ -e "$dir/$name" ] || continue
    target=$(realpath "$dir/$name")
    if [[ $target == /usr/* && -z ${masked[$target]:-} ]]; then
      masked[$target]=1
      args+=(--ro-bind /opt/jail/blocked.sh "$target")
    fi
  done
done

if [ "$mode" = live ]; then
  # Owned by the bridge's own user, so the program cannot swap the socket for a link.
  install -d -o 2001 -g 2001 -m 755 /run/bridge
  args+=(--bind /run/bridge /run/bridge)
fi
# These can be passed through but not listed.
for path in / /usr /opt /opt/jail /etc /run; do args+=(--chmod 0111 "$path"); done
args+=(--remount-ro / --chdir /)

echo 0 > /proc/sys/user/max_user_namespaces

DROP='--clear-groups --inh-caps=-all --bounding-set=-all env -i'
# Only the user may enter the folder, so that comes after dropping root as well.
START="exec setpriv --reuid 2000 --regid 2000 $DROP --chdir=$folder \"\$@\""
if [ "$mode" = live ]; then
  START="setpriv --reuid 2001 --regid 2001 $DROP /usr/local/bin/node /opt/jail/bridge.mjs & $START"
fi
# Read from a pipe, because process 1 is bwrap and its command line is visible inside.
exec bwrap --args 9 9< <(printf '%s\0' "${args[@]}") -- /bin/bash -c "$START" jail "$@"
