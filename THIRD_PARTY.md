# Third-party notices

## Opensky

- Source: https://github.com/saadkamal/opensky (read locally from `reference/`, not committed)
- Copyright (c) 2026 Saad Kamal and Opensky contributors
- License: MIT

Status: **no code copied.** We read the files listed in `NOTES.md` for ideas only. If any code or text from Opensky is copied into Skydriver later, paste the full MIT notice below and name the files it is in.

```
MIT License

Copyright (c) 2026 Saad Kamal and Opensky contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## DeepSeek Harness (study only)

- Source: https://github.com/deepseek-ai/deepseek-harness (read on 28 Dec 2026)
- Copyright (c) 2026 DeepSeek
- License: MIT

Status: **no code copied.** Read for ideas only in Stage 1 (`docs/harness-study.md`). If any code or text from deepseek-harness is copied later, paste the full MIT notice below and name the files it is in.

```
MIT License

Copyright (c) 2026 DeepSeek

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Memory papers and repos (planning only)

Read for planning only on 25 December 2026. **No code copied and no package added.**

- Hy-Memory, https://github.com/Tencent-Hunyuan/Hy-Memory — Apache-2.0, Python SDK `hy-memory` (2.0.x).
- SimpleMem, https://github.com/aiming-lab/SimpleMem — MIT, Python package `simplemem`. See `MEMORY_PLAN.md` for what we take (ideas) and why the packages do not run in our Worker.

## npm packages

See `package-lock.json`. No package code is modified.

## @mozilla/readability (browsing)

- Package: `@mozilla/readability`
- Version: 0.6.0 (pinned in package.json)
- Source: https://github.com/mozilla/readability
- License: Apache-2.0
- Used in: `src/lib/browse.ts` (extracts article text from fetched HTML pages)
- Usage: bundled as a normal npm dependency. No code modified.

Apache-2.0 license notice (full text in node_modules/@mozilla/readability/LICENSE.md):

```
Copyright (c) Mozilla and contributors

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
```
