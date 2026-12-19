#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0
# Development only: receives the reports of diag.py (curl -T, from the VM at 10.0.2.2:8001) into the shared folder's diag/.
#   python3 upload-server.py /mnt/f/machines-virtuelles/partage/diag
import http.server, os, sys

DIR = sys.argv[1] if len(sys.argv) > 1 else '.'
os.makedirs(DIR, exist_ok=True)


class Handler(http.server.BaseHTTPRequestHandler):
    def do_PUT(self):
        name = os.path.basename(self.path) or 'report.txt'
        size = int(self.headers.get('Content-Length', 0))
        if size > 2_000_000:
            self.send_response(413)
            self.end_headers()
            return
        with open(os.path.join(DIR, name), 'wb') as f:
            f.write(self.rfile.read(size))
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b'ok\n')


http.server.HTTPServer(('127.0.0.1', 8001), Handler).serve_forever()
