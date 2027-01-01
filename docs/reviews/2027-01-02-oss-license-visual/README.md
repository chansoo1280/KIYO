# Android transitive license notices: CI visual evidence

Exact unmodified full screenshot pairs and diff files from [CI run 53209997430, artifact 18429218662](https://github.com/chansoo1280/KIYO/actions/runs/53209997430/artifacts/18429218662).

- Base dev: 1fdb5b637125906637c0576e908ee6bb6d6ab275
- PR #187 source: 3c377824a25455165286bfb66a799294b51635a6
- CI synthetic merge candidate: f69a7ab15361316545b6497eb6b09029d788a393
- 156/158 matched exactly; only compact/all-pages.spec.ts/licenses.png and phone/all-pages.spec.ts/licenses.png changed. No missing/new state.
- Both pages are 106px taller, reflecting two explicitly enumerated Android dependency notices (Okio 3.4.0 Apache-2.0, Protocol Buffers 4.28.2 BSD-3-Clause) plus narrowing the AndroidX umbrella label. Pixel-identical prefix: phone 2242 rows, compact 2201 rows. Crops are for human review; approval must use unchanged original image hashes.

| View | Base dimensions | Candidate dimensions | SHA256 base | SHA256 candidate |
| --- | --- | --- | --- | --- |
| Phone | 384x2619 | 384x2725 | d7cbc81142f2a36d5fdf025e0c381ae074b80ac971789b8f53842dd1d28f469b | 6173874c2988d871c4743a572750bb342a95cdf6c1cc3fc0d857126ce412707a |
| Compact | 320x2678 | 320x2784 | 1953926397349cd15595a0d8ec046123183c36a6548768409a57b879a6740184 | 3fde4d89074730f89562c512bc9e4d4a10113069eaf4bc7249a2744dbb8f8c11 |
