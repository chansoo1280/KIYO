#!/usr/bin/env bash
# Generate a disposable CA and a SAN-validated loopback HTTPS certificate.
# Never use the system trust store, a real domain, or a user's credentials.
set -euo pipefail
dir="$1"
openssl_bin="${OPENSSL_BIN:-openssl}"
mkdir -p "$dir"
cat > "$dir/ca.cnf" <<'CONF'
[req]
distinguished_name = subject
x509_extensions = ca_extensions
prompt = no
[subject]
CN = KIYO temporary simulator fixture CA
[ca_extensions]
basicConstraints = critical,CA:TRUE
keyUsage = critical,keyCertSign,cRLSign
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid:always
CONF
cat > "$dir/server.cnf" <<'CONF'
[req]
distinguished_name = subject
prompt = no
[subject]
CN = localhost
[server_extensions]
basicConstraints = critical,CA:FALSE
keyUsage = critical,digitalSignature,keyEncipherment
extendedKeyUsage = serverAuth
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid,issuer
subjectAltName = DNS:localhost,IP:127.0.0.1
CONF
"$openssl_bin" version
"$openssl_bin" req -x509 -newkey rsa:2048 -nodes -days 1 -sha256 -config "$dir/ca.cnf" -keyout "$dir/ca.key" -out "$dir/ca.pem"
"$openssl_bin" req -new -newkey rsa:2048 -nodes -sha256 -config "$dir/server.cnf" -keyout "$dir/server.key" -out "$dir/server.csr"
"$openssl_bin" x509 -req -in "$dir/server.csr" -CA "$dir/ca.pem" -CAkey "$dir/ca.key" -CAcreateserial -out "$dir/server.pem" -days 1 -sha256 -extfile "$dir/server.cnf" -extensions server_extensions
"$openssl_bin" verify -purpose sslserver -verify_ip 127.0.0.1 -CAfile "$dir/ca.pem" "$dir/server.pem"
"$openssl_bin" verify -purpose sslserver -verify_hostname localhost -CAfile "$dir/ca.pem" "$dir/server.pem"
"$openssl_bin" x509 -in "$dir/ca.pem" -noout -subject -issuer -fingerprint -sha256
"$openssl_bin" x509 -in "$dir/server.pem" -noout -subject -issuer -fingerprint -sha256
