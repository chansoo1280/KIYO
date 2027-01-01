"""Disposable iOS CI fixture. HTTPS on loopback only; no credential POST endpoint."""
import functools
import http.server
import ssl
import sys
from pathlib import Path

handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=Path(__file__).parent / "fixtures")
server = http.server.ThreadingHTTPServer(("127.0.0.1", 18765), handler)
context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
context.minimum_version = ssl.TLSVersion.TLSv1_2
context.load_cert_chain(sys.argv[1], sys.argv[2])
server.socket = context.wrap_socket(server.socket, server_side=True)
server.serve_forever()
