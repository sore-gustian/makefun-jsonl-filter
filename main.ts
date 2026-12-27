// Byte-scanner JSONL object filter: no JSON.parse, no decoding, no re-encoding.
// Reads the only file in /input, keeps each line (LF-terminated; a CR is part
// of its line) that is exactly one RFC 8259 object, and writes those lines'
// original bytes plus one LF each to /output/<id>.out. The empty answer is
// still written. Lines whose first non-whitespace byte is not "{" are dropped
// without further work, since no array/string/number/literal can pass.

import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const name = readdirSync("/input")[0];
const input = readFileSync("/input/" + name);

// Output can never exceed input plus one LF for a final unterminated line.
const output = Buffer.allocUnsafe(input.length + 1);
let written = 0;

// Validator state for the line currently being checked, as byte offsets.
let pos = 0;
let end = 0;

function skipWs(): void {
  while (pos < end) {
    const b = input[pos];
    if (b === 32 || b === 9 || b === 13) pos++;
    else break;
  }
}

// A string starting at the opening quote. Raw bytes below 0x20 are malformed;
// escapes are only " \ / b f n r t and u plus four hex digits. Every other
// byte (valid UTF-8 is guaranteed, U+2028 and 0x7F included) stands as-is.
function scanString(): boolean {
  pos++; // opening quote
  while (pos < end) {
    const b = input[pos++];
    if (b === 34) return true;
    if (b < 32) return false;
    if (b !== 92) continue;
    if (pos >= end) return false;
    const esc = input[pos++];
    if (esc === 117) {
      // \uXXXX, a lone surrogate half included: the grammar allows it.
      for (let i = 0; i < 4; i++) {
        if (pos >= end) return false;
        const h = input[pos++];
        const hex =
          (h >= 48 && h <= 57) || (h >= 65 && h <= 70) || (h >= 97 && h <= 102);
        if (!hex) return false;
      }
    } else if (
      esc !== 34 && esc !== 92 && esc !== 47 && esc !== 98 &&
      esc !== 102 && esc !== 110 && esc !== 114 && esc !== 116
    ) {
      return false;
    }
  }
  return false; // unterminated
}

function isDigit(b: number): boolean {
  return b >= 48 && b <= 57;
}

// RFC 8259 number form only: size and precision never matter, so 1e400 and
// 9007199254740993 pass while 01, +1, 1. and .5 do not.
function scanNumber(): boolean {
  if (input[pos] === 45) pos++;
  if (pos >= end) return false;
  if (input[pos] === 48) {
    pos++;
  } else if (input[pos] >= 49 && input[pos] <= 57) {
    while (pos < end && isDigit(input[pos])) pos++;
  } else {
    return false;
  }
  if (pos < end && input[pos] === 46) {
    pos++;
    if (pos >= end || !isDigit(input[pos])) return false;
    while (pos < end && isDigit(input[pos])) pos++;
  }
  if (pos < end && (input[pos] === 101 || input[pos] === 69)) {
    pos++;
    if (pos < end && (input[pos] === 43 || input[pos] === 45)) pos++;
    if (pos >= end || !isDigit(input[pos])) return false;
    while (pos < end && isDigit(input[pos])) pos++;
  }
  return true;
}

function scanLiteral(word: string): boolean {
  for (let i = 0; i < word.length; i++) {
    if (pos >= end || input[pos] !== word.charCodeAt(i)) return false;
    pos++;
  }
  return true;
}

// One JSON value. Nesting is capped at 1000 open containers by the brief, so
// plain recursion stays far inside the stack.
function scanValue(): boolean {
  if (pos >= end) return false;
  const b = input[pos];
  if (b === 123) return scanObject();
  if (b === 91) return scanArray();
  if (b === 34) return scanString();
  if (b === 116) return scanLiteral("true");
  if (b === 102) return scanLiteral("false");
  if (b === 110) return scanLiteral("null");
  return scanNumber();
}

function scanObject(): boolean {
  pos++; // {
  skipWs();
  if (pos < end && input[pos] === 125) {
    pos++;
    return true;
  }
  for (;;) {
    if (pos >= end || input[pos] !== 34 || !scanString()) return false;
    skipWs();
    if (pos >= end || input[pos] !== 58) return false;
    pos++; // :
    skipWs();
    if (!scanValue()) return false;
    skipWs();
    if (pos >= end) return false;
    if (input[pos] === 125) {
      pos++;
      return true;
    }
    if (input[pos] !== 44) return false;
    pos++; // ,
    skipWs();
  }
}

function scanArray(): boolean {
  pos++; // [
  skipWs();
  if (pos < end && input[pos] === 93) {
    pos++;
    return true;
  }
  for (;;) {
    if (!scanValue()) return false;
    skipWs();
    if (pos >= end) return false;
    if (input[pos] === 93) {
      pos++;
      return true;
    }
    if (input[pos] !== 44) return false;
    pos++; // ,
    skipWs();
  }
}

// True when bytes [start, stop) are whitespace around exactly one object.
function isObjectLine(start: number, stop: number): boolean {
  pos = start;
  end = stop;
  skipWs();
  if (pos >= end || input[pos] !== 123) return false;
  if (!scanObject()) return false;
  skipWs();
  return pos === end;
}

let lineStart = 0;
for (let i = 0; i <= input.length; i++) {
  const atEnd = i === input.length;
  if (!atEnd && input[i] !== 10) continue;
  if (atEnd && lineStart === input.length) break; // trailing LF: no more lines
  if (isObjectLine(lineStart, i)) {
    input.copy(output, written, lineStart, i);
    written += i - lineStart;
    output[written++] = 10;
  }
  lineStart = i + 1;
}

writeFileSync("/output/" + name.replace(/\.in$/, ".out"), output.subarray(0, written));
