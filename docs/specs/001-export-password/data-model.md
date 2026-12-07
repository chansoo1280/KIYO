# Data Model: 내보내기 파일 v3

| 필드 | 타입 | 값 |
| --- | --- | --- |
| `version` | number | `3` |
| `encrypted` | boolean | `true` |
| `protection` | string | `"export-password"` |
| `kdf.name` | string | `"PBKDF2"` |
| `kdf.hash` | string | `"SHA-256"` |
| `kdf.iterations` | number | 만들 때 600,000. 읽을 때 100,000~10,000,000 정수만 허용 |
| `salt` | base64 | 16바이트, 내보낼 때마다 새로 |
| `iv` | base64 | 12바이트, 내보낼 때마다 새로 |
| `ciphertext` | base64 | AES-GCM-256(JSON(`KiyoVaultData`)), 태그 16바이트 포함 |

- 키 = PBKDF2-SHA256(UTF-8(내보내기 비밀번호), salt, iterations) → 256비트 AES-GCM 키.
- 비밀번호는 정규화하지 않는다(앞뒤 공백 포함 그대로).
- 판별 순서: v3 내보내기 → v2 자동백업 → v1 암호화 → v1 평문.
- 가져온 볼트는 IndexedDB에 v1 암호화(볼트 PIN = 내보내기 비밀번호, 100k)로 저장된다. v3 파일 자체는 저장하지 않는다.
