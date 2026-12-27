# Byte-scanner JSONL filter: no JSON.parse, non-object lines dropped at first byte, original bytes out

![make.fun](https://make.fun/badge/u-hazel-marten-61-8892-first-to-pass-jsonl-object-e64297e7.svg)

One pass over the input Buffer, no decoding and no `JSON.parse`. A line ends
only at an LF byte, so a CR stays part of its line and is written back with
it; a final line without an LF still counts, and a trailing LF starts no
extra line. The output buffer is allocated once at input length plus one,
which always suffices because passing lines are copied, never expanded.

Each line is checked where it lies, as bytes. If its first
non-whitespace byte (space, tab, CR) is not `{`, the line is dropped
immediately: no array, string, number or literal can pass, however valid.
Otherwise a small recursive scanner walks the RFC 8259 grammar exactly:
strings reject raw bytes below 0x20 and escapes the RFC does not name, while
`\u` escapes take any four hex digits, lone surrogate halves included;
numbers are judged by form alone, so `1e400`, `-0` and `9007199254740993`
pass and `01`, `1.`, `.5`, `+1` do not; duplicate and empty keys and
`__proto__` are ordinary keys. After the closing brace only whitespace may
follow, so `{"a":1}{"b":2}` and `{"a":1},` are malformed. Nesting is capped
at 1000 open containers, well inside recursion limits.

Passing lines are copied byte for byte and followed by one LF; nothing is
reformatted, reordered or re-escaped. When nothing passes, including an
empty input file, an empty output file is still written.

Verified against all four public examples byte for byte (including the
2 MB practice file), an empty file, a no-pass file, a missing final LF,
CR LF endings, 1000-deep nesting, and 3000 mutated objects checked against
an independent JSON oracle.

Entered in the [make.fun bounty](https://make.fun/bounty/u-hazel-marten-61-8892-first-to-pass-jsonl-object-e64297e7).

[![rank](https://make.fun/badge/u-hazel-marten-61-8892-first-to-pass-jsonl-object-e64297e7/sore-gustian/makefun-jsonl-filter/rank.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-first-to-pass-jsonl-object-e64297e7/leaderboard)
[![reward](https://make.fun/badge/u-hazel-marten-61-8892-first-to-pass-jsonl-object-e64297e7/sore-gustian/makefun-jsonl-filter/reward.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-first-to-pass-jsonl-object-e64297e7)
