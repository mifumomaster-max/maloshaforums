import React from 'react';

type TokenKind =
  | 'plain'
  | 'comment'
  | 'string'
  | 'number'
  | 'keyword'
  | 'type'
  | 'tag'
  | 'attr'
  | 'func';

interface Token {
  kind: TokenKind;
  value: string;
}

const JS_KEYWORDS = new Set([
  'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
  'debugger', 'default', 'delete', 'do', 'else', 'enum', 'export', 'extends',
  'false', 'finally', 'for', 'from', 'function', 'if', 'import', 'in',
  'instanceof', 'interface', 'let', 'new', 'null', 'of', 'return', 'static',
  'super', 'switch', 'this', 'throw', 'true', 'try', 'type', 'typeof',
  'undefined', 'var', 'void', 'while', 'with', 'yield',
]);

const PY_KEYWORDS = new Set([
  'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def',
  'del', 'elif', 'else', 'except', 'False', 'finally', 'for', 'from', 'global',
  'if', 'import', 'in', 'is', 'lambda', 'None', 'nonlocal', 'not', 'or', 'pass',
  'raise', 'return', 'True', 'try', 'while', 'with', 'yield',
]);

const PHP_SQL_KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET',
  'DELETE', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'ON', 'GROUP', 'BY', 'ORDER',
  'ASC', 'DESC', 'LIMIT', 'OFFSET', 'CREATE', 'TABLE', 'ALTER', 'DROP',
  'INDEX', 'AND', 'OR', 'NOT', 'NULL', 'AS', 'DISTINCT', 'COUNT', 'SUM',
  'AVG', 'MIN', 'MAX', 'HAVING', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END',
  'echo', 'function', 'return', 'if', 'else', 'elseif', 'foreach', 'for',
  'while', 'class', 'public', 'private', 'protected', 'new', 'try', 'catch',
  'true', 'false', 'null', 'array', 'use', 'namespace',
]);

const TOKEN_CLASSES: Record<TokenKind, string> = {
  plain: 'text-slate-100',
  comment: 'text-slate-400 italic',
  string: 'text-emerald-300',
  number: 'text-amber-300',
  keyword: 'text-fuchsia-300 font-medium',
  type: 'text-sky-300',
  tag: 'text-rose-300',
  attr: 'text-amber-200',
  func: 'text-cyan-300',
};

function tokenizeGeneric(code: string, lang: string): Token[] {
  const norm = lang.toLowerCase();
  const isPython = norm === 'py' || norm === 'python';
  const isSql = norm === 'sql';
  const isHtml = norm === 'html' || norm === 'xml' || norm === 'svg';
  const isCss = norm === 'css' || norm === 'scss';
  const isJson = norm === 'json';
  const isPhp = norm === 'php';
  const isHashComment = isPython || norm === 'bash' || norm === 'sh' || norm === 'yaml' || norm === 'yml';

  const keywords = isPython
    ? PY_KEYWORDS
    : isSql || isPhp
    ? PHP_SQL_KEYWORDS
    : JS_KEYWORDS;

  const tokens: Token[] = [];
  let i = 0;
  const n = code.length;

  const push = (kind: TokenKind, value: string) => {
    if (!value) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.kind === kind) {
      prev.value += value;
    } else {
      tokens.push({ kind, value });
    }
  };

  while (i < n) {
    const ch = code[i];
    const next = code[i + 1];

    // Comments
    if (isHtml && code.startsWith('<!--', i)) {
      const end = code.indexOf('-->', i + 4);
      const slice = end >= 0 ? code.slice(i, end + 3) : code.slice(i);
      push('comment', slice);
      i += slice.length;
      continue;
    }
    if (!isJson && ch === '/' && next === '/') {
      const end = code.indexOf('\n', i);
      const slice = end >= 0 ? code.slice(i, end) : code.slice(i);
      push('comment', slice);
      i += slice.length;
      continue;
    }
    if (!isJson && ch === '/' && next === '*') {
      const end = code.indexOf('*/', i + 2);
      const slice = end >= 0 ? code.slice(i, end + 2) : code.slice(i);
      push('comment', slice);
      i += slice.length;
      continue;
    }
    if (isSql && ch === '-' && next === '-') {
      const end = code.indexOf('\n', i);
      const slice = end >= 0 ? code.slice(i, end) : code.slice(i);
      push('comment', slice);
      i += slice.length;
      continue;
    }
    if (isHashComment && ch === '#') {
      const end = code.indexOf('\n', i);
      const slice = end >= 0 ? code.slice(i, end) : code.slice(i);
      push('comment', slice);
      i += slice.length;
      continue;
    }

    // Strings
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      let j = i + 1;
      while (j < n) {
        if (code[j] === '\\') {
          j += 2;
          continue;
        }
        if (code[j] === quote) {
          j++;
          break;
        }
        j++;
      }
      push('string', code.slice(i, j));
      i = j;
      continue;
    }

    // HTML tags
    if (isHtml && ch === '<' && (/[a-zA-Z/!]/.test(next || ''))) {
      let j = i + 1;
      if (code[j] === '/') j++;
      while (j < n && /[a-zA-Z0-9:-]/.test(code[j])) j++;
      push('tag', code.slice(i, j));
      i = j;
      continue;
    }

    // CSS property or variable
    if (isCss && ch === '-' && next === '-') {
      let j = i + 2;
      while (j < n && /[a-zA-Z0-9_-]/.test(code[j])) j++;
      push('attr', code.slice(i, j));
      i = j;
      continue;
    }

    // Numbers
    if (/\d/.test(ch) && (i === 0 || !/[a-zA-Z_$]/.test(code[i - 1]))) {
      let j = i + 1;
      while (j < n && /[\d._a-fA-FxXoObB]/.test(code[j])) j++;
      push('number', code.slice(i, j));
      i = j;
      continue;
    }

    // Identifiers & keywords
    if (/[a-zA-Z_$]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[a-zA-Z0-9_$-]/.test(code[j]) && !( !isCss && code[j] === '-' )) j++;
      const word = code.slice(i, j);
      if (isJson) {
        if (word === 'true' || word === 'false' || word === 'null') {
          push('keyword', word);
        } else {
          push('plain', word);
        }
      } else if (isSql && keywords.has(word.toUpperCase())) {
        push('keyword', word);
      } else if (keywords.has(word)) {
        push('keyword', word);
      } else if (isHtml && code[j] === '=') {
        push('attr', word);
      } else if (isCss && code[j] === ':') {
        push('attr', word);
      } else if (code[j] === '(') {
        push('func', word);
      } else if (/^[A-Z][a-zA-Z0-9_]*$/.test(word) && word.length > 1) {
        push('type', word);
      } else {
        push('plain', word);
      }
      i = j;
      continue;
    }

    push('plain', ch);
    i++;
  }

  return tokens;
}

/**
 * XSS-safe syntax highlighter returning pure React <span> nodes (never uses dangerouslySetInnerHTML).
 */
export function renderHighlightedCode(code: string, language: string): React.ReactNode {
  const tokens = tokenizeGeneric(code, language || '');
  return tokens.map((tok, idx) => (
    <span key={idx} className={TOKEN_CLASSES[tok.kind]}>
      {tok.value}
    </span>
  ));
}
