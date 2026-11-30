#!/usr/bin/env python3
# Development only, run INSIDE the macOS VM (Terminal): makes the Mac's loopback 127.0.0.1:8080 (API), :3443 (git
# front, https) and :9000 (media storage) lead to the development stack on Windows, which the VM reaches as 10.0.2.2
# (QEMU user-mode networking). The iOS Simulator shares the Mac's network, so a development build made with
# dev_server=http://127.0.0.1:8080 uses the same addresses as an Android phone over adb reverse, including the
# repository address the server hands out (https://127.0.0.1:3443/...), which the stack's certificate covers.
#
# Usage: python3 ios-sim-relay.py        (Ctrl-C stops it; native/ios/README.md, "Simulator against the local dev stack")
#
# Listens on 127.0.0.1 only: nothing is reachable from outside the Mac. Standard library only (Python 3.8 or later).
import asyncio
import sys

HOST = "10.0.2.2"
PORTS = (8080, 3443, 9000)


async def pipe(reader, writer):
    try:
        while True:
            data = await reader.read(65536)
            if not data:
                break
            writer.write(data)
            await writer.drain()
    except (ConnectionError, OSError):
        pass
    finally:
        try:
            writer.close()
        except OSError:
            pass


def handler(port):
    async def handle(client_reader, client_writer):
        try:
            upstream_reader, upstream_writer = await asyncio.wait_for(asyncio.open_connection(HOST, port), 10)
        except (OSError, asyncio.TimeoutError) as e:
            print(f"{HOST}:{port} does not answer ({e}): is the development stack running on Windows?", file=sys.stderr)
            client_writer.close()
            return
        await asyncio.gather(pipe(client_reader, upstream_writer), pipe(upstream_reader, client_writer))
    return handle


async def main():
    servers = []
    for port in PORTS:
        try:
            servers.append(await asyncio.start_server(handler(port), "127.0.0.1", port))
        except OSError as e:
            sys.exit(f"cannot listen on 127.0.0.1:{port}: {e} (another relay already running?)")
    print("relaying " + ", ".join(f"127.0.0.1:{p}" for p in PORTS) + f" to {HOST}; Ctrl-C stops")
    await asyncio.gather(*(s.serve_forever() for s in servers))


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
