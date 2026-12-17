# Third-party notices

These skill folders are plain-file copies. They are not plugins. Some skill folders also have a local `agents/openai.yaml`, added so Codex and Cursor discover it the same way as the skills already in this directory. That file is not from upstream. The Matt Pocock skills instead carry the `agents/openai.yaml` shipped upstream.

None of the skills below tell an agent to merge, push to `main`, or rewrite history. No instruction line was removed.

## Matt Pocock

The 27 stable skill folders from Matt Pocock's skills repository (all of `skills/engineering/` and `skills/productivity/`, matching the skills listed in its plugin manifest) are copied here.

- Source: https://github.com/mattpocock/skills
- Commit: `61703f8f71d668e40369940cc95e0d758d02e67b`
- License: MIT
- Copyright (c) 2026 Matt Pocock

Paths copied from that commit:

- `skills/engineering/ask-matt`
- `skills/engineering/diagnosing-bugs`
- `skills/engineering/grill-with-docs`
- `skills/engineering/triage`
- `skills/engineering/improve-codebase-architecture`
- `skills/engineering/setup-matt-pocock-skills`
- `skills/engineering/tdd`
- `skills/engineering/to-spec`
- `skills/engineering/to-tickets`
- `skills/engineering/wayfinder`
- `skills/engineering/implement`
- `skills/engineering/implement-spec`
- `skills/engineering/prototype`
- `skills/engineering/research`
- `skills/engineering/domain-modeling`
- `skills/engineering/codebase-design`
- `skills/engineering/code-review`
- `skills/engineering/pr`
- `skills/engineering/retro`
- `skills/engineering/wizard`
- `skills/productivity/grill-me`
- `skills/productivity/grilling`
- `skills/productivity/handoff`
- `skills/productivity/teach`
- `skills/productivity/to-questionnaire`
- `skills/productivity/wait-what`
- `skills/productivity/writing-for-agents`

`pr/SKILL.md` has one added line for this repository: phone-width before/after screenshots are required, and the agent must never merge; Kaelen approves merges. Every other file in these skills is verbatim from the commit above, including each skill's upstream `agents/openai.yaml`.

The Summary section of `pr` is credited to Dex Horthy's `show-me` skill. See `pr/CREDITS.md`.

### MIT License

Copyright (c) 2026 Matt Pocock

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

## web-design-guidelines

- Source: https://github.com/vercel-labs/agent-skills
- Path: `skills/web-design-guidelines`
- Commit: `5a37a6329fbad3666c3207392a6a7c0110e92efb`
- License: MIT, as stated in that repository's README. The repository has no root LICENSE file.

`references/command.md` is a snapshot of https://github.com/vercel-labs/web-interface-guidelines `command.md` at `434b7f91364665f2f733b310ec54809bf8f37937`. That repository is MIT, Copyright (c) 2025 Vercel Labs. The full notice is below.

### MIT License

Copyright (c) 2025 Vercel Labs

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

## frontend-design

- Source: https://github.com/anthropics/skills
- Path: `skills/frontend-design`
- Commit: `e4bb5d960d87126ff3b3a8af1a104b7db67560ba`
- License: Apache License 2.0
- Full text: `frontend-design/LICENSE.txt` (copied with the skill folder)

## frontend-design-deslop

- Source: https://github.com/samber/cc-skills
- Path: `skills/frontend-design-deslop`
- Commit: `50a33836b20f690c668af557bd9ef9d07a8c7ef2`
- License: MIT
- Copyright (c) 2026 Samuel Berthe

Modification: the frontmatter `description` is narrowed so the skill triggers only for theming, color tokens, palettes, and light/dark mode. The rest of the folder is verbatim.

### MIT License

Copyright (c) 2026 Samuel Berthe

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

## awesome-bug-fix, awesome-security-audit, awesome-code-review

- Source: https://github.com/khasky/awesome-agent-skills
- Paths: `skills/awesome-bug-fix`, `skills/awesome-security-audit`, `skills/awesome-code-review`
- Commit: `994683b40803a74bbc7791f1cd6c8ae342a523ce`
- License: MIT
- Copyright (c) 2026 Khasky

Only these three skill folders were copied. Each folder is verbatim aside from the local `agents/openai.yaml`.

### MIT License

Copyright (c) 2026 Khasky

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

## web-perf

- Source: https://github.com/cloudflare/skills
- Path: `skills/web-perf`
- Commit: `ff191de7d903788eceaf516a514ae7d3b56b924a`
- License: Apache License 2.0

The upstream skill folder has no license file. The repository root `LICENSE` is included here as `web-perf/LICENSE`. That file is the Apache License 2.0 text.

## glassmorphism

- Source: https://github.com/iart-ai/web-animation-skills
- Path: `skills/glassmorphism`
- Commit: `ed3a045192679b24d32090ee7a983871311ababd`
- License: MIT
- Copyright (c) 2026 iart.ai

Folder copied verbatim, except: the upstream `README.md` was an empty file and is not included, and `agents/openai.yaml` is local (not from upstream). `SKILL.md` mentions helper scripts in the upstream repo's `scripts/` folder (`seek-shot.sh`, `contact-sheet.sh`); those were not copied, so use plain Playwright screenshots instead. No instruction line was removed, and nothing in the skill tells an agent to merge, push to `main`, or rewrite history.

### MIT License

Copyright (c) 2026 iart.ai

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
