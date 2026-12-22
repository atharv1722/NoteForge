import type {
  DatabaseCellValue,
  DatabaseData,
  DatabasePropertySchema,
  DatabaseRow,
} from '../../shared/types';
import type { DatabaseRegistryEntry } from './databaseStore';
import { getRowTitle } from './databaseHelpers';
import {
  computeRollupValue,
  resolveTargetDatabase,
} from './relationRollupEngine';

/**
 * Safe Formula Engine (Zero `eval()` / Zero `new Function()`).
 * Uses a character-level tokenizer, recursive-descent AST parser, and pure AST walker.
 */

export type FormulaValue = string | number | boolean | string[] | null;

export type FormulaEvalResult =
  | { ok: true; value: FormulaValue }
  | { ok: false; error: string };

class FormulaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FormulaError';
  }
}

type TokenType =
  | 'NUMBER'
  | 'STRING'
  | 'BOOLEAN'
  | 'IDENT'
  | 'OP'
  | 'LPAREN'
  | 'RPAREN'
  | 'COMMA'
  | 'EOF';

interface Token {
  type: TokenType;
  value: string;
  pos: number;
}

const BANNED_IDENTIFIERS = new Set([
  'window',
  'document',
  'globalThis',
  'global',
  'process',
  'Function',
  'eval',
  'setTimeout',
  'setInterval',
  'constructor',
  '__proto__',
  'prototype',
  'fetch',
  'XMLHttpRequest',
  'localStorage',
  'indexedDB',
  'import',
  'require',
]);

export function tokenizeFormula(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const n = input.length;

  while (i < n) {
    const ch = input[i];

    // Skip whitespace
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Disallow member access, brackets, braces, semicolons
    if (ch === '.' || ch === '[' || ch === ']' || ch === '{' || ch === '}' || ch === ';') {
      // Allow decimal point ONLY when immediately part of a number like .5
      if (ch === '.' && i + 1 < n && /[0-9]/.test(input[i + 1])) {
        // handled in number branch below
      } else {
        throw new FormulaError(`Unexpected character "${ch}" at position ${i + 1}`);
      }
    }

    // Numbers
    if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < n && /[0-9]/.test(input[i + 1]))) {
      const start = i;
      let hasDot = false;
      while (i < n) {
        const c = input[i];
        if (/[0-9]/.test(c)) {
          i++;
        } else if (c === '.' && !hasDot) {
          hasDot = true;
          i++;
        } else {
          break;
        }
      }
      tokens.push({ type: 'NUMBER', value: input.slice(start, i), pos: start });
      continue;
    }

    // Strings ("..." or '...')
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const start = i;
      i++;
      let str = '';
      let closed = false;
      while (i < n) {
        const c = input[i];
        if (c === '\\') {
          if (i + 1 >= n) {
            throw new FormulaError('Unterminated escape sequence in string');
          }
          const esc = input[i + 1];
          if (esc === 'n') str += '\n';
          else if (esc === 't') str += '\t';
          else str += esc;
          i += 2;
          continue;
        }
        if (c === quote) {
          closed = true;
          i++;
          break;
        }
        str += c;
        i++;
      }
      if (!closed) {
        throw new FormulaError(`Unterminated string literal at position ${start + 1}`);
      }
      tokens.push({ type: 'STRING', value: str, pos: start });
      continue;
    }

    // Punctuation
    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: '(', pos: i++ });
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ')', pos: i++ });
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'COMMA', value: ',', pos: i++ });
      continue;
    }

    // Two-character operators
    const two = input.slice(i, i + 2);
    if (
      two === '==' ||
      two === '!=' ||
      two === '<=' ||
      two === '>=' ||
      two === '&&' ||
      two === '||'
    ) {
      tokens.push({ type: 'OP', value: two, pos: i });
      i += 2;
      continue;
    }

    // Explicitly reject single '=' assignment
    if (ch === '=') {
      throw new FormulaError('Assignment "=" is not allowed; use "==" for comparison');
    }

    // Single-character operators
    if (
      ch === '+' ||
      ch === '-' ||
      ch === '*' ||
      ch === '/' ||
      ch === '%' ||
      ch === '<' ||
      ch === '>' ||
      ch === '!'
    ) {
      tokens.push({ type: 'OP', value: ch, pos: i++ });
      continue;
    }

    // Identifiers / keywords
    if (/[a-zA-Z_]/.test(ch)) {
      const start = i;
      while (i < n && /[a-zA-Z0-9_]/.test(input[i])) {
        i++;
      }
      const word = input.slice(start, i);
      if (BANNED_IDENTIFIERS.has(word)) {
        throw new FormulaError(`Unsafe identifier "${word}" is not permitted`);
      }
      const lower = word.toLowerCase();
      if (lower === 'true' || lower === 'false') {
        tokens.push({ type: 'BOOLEAN', value: lower, pos: start });
      } else if (lower === 'and' || lower === 'or' || lower === 'not') {
        tokens.push({ type: 'OP', value: lower, pos: start });
      } else {
        tokens.push({ type: 'IDENT', value: word, pos: start });
      }
      continue;
    }

    throw new FormulaError(`Unexpected character "${ch}" at position ${i + 1}`);
  }

  tokens.push({ type: 'EOF', value: '', pos: n });
  return tokens;
}

// ================= AST NODES =================

export type FormulaAstNode =
  | { kind: 'literal'; value: string | number | boolean | null }
  | { kind: 'unary'; op: '-' | '+' | 'not'; operand: FormulaAstNode }
  | {
      kind: 'binary';
      op:
        | '+'
        | '-'
        | '*'
        | '/'
        | '%'
        | '=='
        | '!='
        | '<'
        | '<='
        | '>'
        | '>='
        | 'and'
        | 'or';
      left: FormulaAstNode;
      right: FormulaAstNode;
    }
  | { kind: 'call'; callee: string; args: FormulaAstNode[] };

class FormulaParser {
  private tokens: Token[];
  private cursor = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token {
    return this.tokens[this.cursor] ?? { type: 'EOF', value: '', pos: 0 };
  }

  private consume(): Token {
    const tok = this.peek();
    this.cursor++;
    return tok;
  }

  private expect(type: TokenType, msg?: string): Token {
    const tok = this.peek();
    if (tok.type !== type) {
      throw new FormulaError(
        msg ?? `Expected ${type} but found "${tok.value || 'end of formula'}"`
      );
    }
    return this.consume();
  }

  parse(): FormulaAstNode {
    const expr = this.parseOr();
    const trailing = this.peek();
    if (trailing.type !== 'EOF') {
      throw new FormulaError(`Unexpected token "${trailing.value}"`);
    }
    return expr;
  }

  private parseOr(): FormulaAstNode {
    let left = this.parseAnd();
    while (
      this.peek().type === 'OP' &&
      (this.peek().value === 'or' || this.peek().value === '||')
    ) {
      this.consume();
      const right = this.parseAnd();
      left = { kind: 'binary', op: 'or', left, right };
    }
    return left;
  }

  private parseAnd(): FormulaAstNode {
    let left = this.parseEquality();
    while (
      this.peek().type === 'OP' &&
      (this.peek().value === 'and' || this.peek().value === '&&')
    ) {
      this.consume();
      const right = this.parseEquality();
      left = { kind: 'binary', op: 'and', left, right };
    }
    return left;
  }

  private parseEquality(): FormulaAstNode {
    let left = this.parseComparison();
    while (
      this.peek().type === 'OP' &&
      (this.peek().value === '==' || this.peek().value === '!=')
    ) {
      const op = this.consume().value as '==' | '!=';
      const right = this.parseComparison();
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  private parseComparison(): FormulaAstNode {
    let left = this.parseAdditive();
    while (
      this.peek().type === 'OP' &&
      (this.peek().value === '<' ||
        this.peek().value === '<=' ||
        this.peek().value === '>' ||
        this.peek().value === '>=')
    ) {
      const op = this.consume().value as '<' | '<=' | '>' | '>=';
      const right = this.parseAdditive();
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  private parseAdditive(): FormulaAstNode {
    let left = this.parseMultiplicative();
    while (
      this.peek().type === 'OP' &&
      (this.peek().value === '+' || this.peek().value === '-')
    ) {
      const op = this.consume().value as '+' | '-';
      const right = this.parseMultiplicative();
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  private parseMultiplicative(): FormulaAstNode {
    let left = this.parseUnary();
    while (
      this.peek().type === 'OP' &&
      (this.peek().value === '*' ||
        this.peek().value === '/' ||
        this.peek().value === '%')
    ) {
      const op = this.consume().value as '*' | '/' | '%';
      const right = this.parseUnary();
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  private parseUnary(): FormulaAstNode {
    const tok = this.peek();
    if (
      tok.type === 'OP' &&
      (tok.value === '-' ||
        tok.value === '+' ||
        tok.value === 'not' ||
        tok.value === '!')
    ) {
      this.consume();
      const op: '-' | '+' | 'not' =
        tok.value === '!' ? 'not' : (tok.value as '-' | '+' | 'not');
      const operand = this.parseUnary();
      return { kind: 'unary', op, operand };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): FormulaAstNode {
    const tok = this.peek();

    if (tok.type === 'NUMBER') {
      this.consume();
      const n = Number(tok.value);
      if (!Number.isFinite(n)) {
        throw new FormulaError(`Invalid number "${tok.value}"`);
      }
      return { kind: 'literal', value: n };
    }

    if (tok.type === 'STRING') {
      this.consume();
      return { kind: 'literal', value: tok.value };
    }

    if (tok.type === 'BOOLEAN') {
      this.consume();
      return { kind: 'literal', value: tok.value === 'true' };
    }

    if (tok.type === 'LPAREN') {
      this.consume();
      const inner = this.parseOr();
      this.expect('RPAREN', 'Missing closing parenthesis ")"');
      return inner;
    }

    if (tok.type === 'IDENT') {
      this.consume();
      if (this.peek().type !== 'LPAREN') {
        if (tok.value.toLowerCase() === 'pi') {
          return { kind: 'literal', value: Math.PI };
        }
        if (tok.value.toLowerCase() === 'e') {
          return { kind: 'literal', value: Math.E };
        }
        throw new FormulaError(
          `Unknown identifier "${tok.value}". Use prop("${tok.value}") to reference a column`
        );
      }
      this.consume(); // '('
      const args: FormulaAstNode[] = [];
      if (this.peek().type !== 'RPAREN') {
        args.push(this.parseOr());
        while (this.peek().type === 'COMMA') {
          this.consume();
          args.push(this.parseOr());
        }
      }
      this.expect('RPAREN', `Missing ")" after ${tok.value}(...)`);
      return { kind: 'call', callee: tok.value, args };
    }

    throw new FormulaError(
      `Unexpected token "${tok.value || 'end of formula'}"`
    );
  }
}

export function parseFormulaAst(expression: string): FormulaAstNode {
  const tokens = tokenizeFormula(expression);
  return new FormulaParser(tokens).parse();
}

// ================= SAFE AST EVALUATOR =================

export interface FormulaEvalScope {
  getProperty: (name: string) => FormulaValue;
  now?: Date;
}

function isEmptyValue(val: FormulaValue): boolean {
  if (val === null || val === undefined || val === '') return true;
  if (Array.isArray(val)) return val.length === 0;
  return false;
}

function isTruthy(val: FormulaValue): boolean {
  if (val === null || val === undefined) return false;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0 && !Number.isNaN(val);
  if (typeof val === 'string') return val.length > 0;
  if (Array.isArray(val)) return val.length > 0;
  return Boolean(val);
}

function toStrictNumber(val: FormulaValue, context: string): number {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) {
      throw new FormulaError(`Invalid numeric result in ${context}`);
    }
    return val;
  }
  if (typeof val === 'boolean') {
    throw new FormulaError(`Type error in ${context}: expected number, got boolean`);
  }
  if (Array.isArray(val)) {
    throw new FormulaError(`Type error in ${context}: expected number, got list`);
  }
  const trimmed = val.trim();
  if (!trimmed) return 0;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    throw new FormulaError(`Type error in ${context}: "${val}" is not a number`);
  }
  return parsed;
}

function toDisplayString(val: FormulaValue): string {
  if (val === null || val === undefined) return '';
  if (Array.isArray(val)) return val.join(', ');
  return String(val);
}

function parseDateMs(val: FormulaValue, fnName: string): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const str = toDisplayString(val).trim();
  if (!str) {
    throw new FormulaError(`${fnName}() received an empty date`);
  }
  const ms = Date.parse(str);
  if (Number.isNaN(ms)) {
    throw new FormulaError(`${fnName}() received invalid date "${str}"`);
  }
  return ms;
}

function evalAst(node: FormulaAstNode, scope: FormulaEvalScope): FormulaValue {
  switch (node.kind) {
    case 'literal':
      return node.value;

    case 'unary': {
      const v = evalAst(node.operand, scope);
      if (node.op === 'not') return !isTruthy(v);
      const num = toStrictNumber(v, `unary "${node.op}"`);
      return node.op === '-' ? -num : num;
    }

    case 'binary': {
      if (node.op === 'and') {
        const left = evalAst(node.left, scope);
        if (!isTruthy(left)) return false;
        return isTruthy(evalAst(node.right, scope));
      }
      if (node.op === 'or') {
        const left = evalAst(node.left, scope);
        if (isTruthy(left)) return true;
        return isTruthy(evalAst(node.right, scope));
      }

      const l = evalAst(node.left, scope);
      const r = evalAst(node.right, scope);

      if (node.op === '+') {
        if (typeof l === 'boolean' || typeof r === 'boolean') {
          throw new FormulaError('Type error: cannot apply "+" to boolean');
        }
        if (typeof l === 'string' || typeof r === 'string' || Array.isArray(l) || Array.isArray(r)) {
          // If both are non-empty numeric? No, if either is explicitly string (and not null), concatenate
          if (
            (typeof l === 'string' && l !== '') ||
            (typeof r === 'string' && r !== '') ||
            Array.isArray(l) ||
            Array.isArray(r)
          ) {
            return toDisplayString(l) + toDisplayString(r);
          }
        }
        return toStrictNumber(l, '"+"') + toStrictNumber(r, '"+"');
      }

      if (node.op === '-') {
        return toStrictNumber(l, '"-"') - toStrictNumber(r, '"-"');
      }
      if (node.op === '*') {
        return (
          Math.round(toStrictNumber(l, '"*"') * toStrictNumber(r, '"*"') * 1e8) /
          1e8
        );
      }
      if (node.op === '/') {
        const denom = toStrictNumber(r, '"/"');
        if (denom === 0) {
          throw new FormulaError('Division by zero');
        }
        return Math.round((toStrictNumber(l, '"/"') / denom) * 1e8) / 1e8;
      }
      if (node.op === '%') {
        const denom = toStrictNumber(r, '"%"');
        if (denom === 0) {
          throw new FormulaError('Modulo by zero');
        }
        return toStrictNumber(l, '"%"') % denom;
      }

      if (node.op === '==' || node.op === '!=') {
        let eq = false;
        if (isEmptyValue(l) && isEmptyValue(r)) {
          eq = true;
        } else if (typeof l === 'number' && typeof r === 'number') {
          eq = l === r;
        } else if (typeof l === 'boolean' && typeof r === 'boolean') {
          eq = l === r;
        } else {
          eq = toDisplayString(l) === toDisplayString(r);
        }
        return node.op === '==' ? eq : !eq;
      }

      // Comparisons: <, <=, >, >=
      if (
        (typeof l === 'number' || l === null || l === '') &&
        (typeof r === 'number' || r === null || r === '') &&
        !(typeof l === 'string' && typeof r === 'string' && l !== '' && r !== '')
      ) {
        const nl = toStrictNumber(l, `"${node.op}"`);
        const nr = toStrictNumber(r, `"${node.op}"`);
        if (node.op === '<') return nl < nr;
        if (node.op === '<=') return nl <= nr;
        if (node.op === '>') return nl > nr;
        return nl >= nr;
      }

      const sl = toDisplayString(l);
      const sr = toDisplayString(r);
      if (node.op === '<') return sl < sr;
      if (node.op === '<=') return sl <= sr;
      if (node.op === '>') return sl > sr;
      return sl >= sr;
    }

    case 'call': {
      const fn = node.callee;
      const fnLower = fn.toLowerCase();

      if (fnLower === 'prop') {
        if (node.args.length !== 1) {
          throw new FormulaError('prop() requires exactly 1 property name');
        }
        const propNameVal = evalAst(node.args[0], scope);
        if (typeof propNameVal !== 'string' || !propNameVal.trim()) {
          throw new FormulaError('prop() argument must be a property name string');
        }
        return scope.getProperty(propNameVal);
      }

      if (fnLower === 'if') {
        if (node.args.length !== 3) {
          throw new FormulaError('if(condition, thenValue, elseValue) requires 3 arguments');
        }
        const cond = evalAst(node.args[0], scope);
        return isTruthy(cond)
          ? evalAst(node.args[1], scope)
          : evalAst(node.args[2], scope);
      }

      if (fnLower === 'empty') {
        if (node.args.length !== 1) {
          throw new FormulaError('empty() requires 1 argument');
        }
        return isEmptyValue(evalAst(node.args[0], scope));
      }

      if (fnLower === 'concat') {
        if (node.args.length < 1) {
          throw new FormulaError('concat() requires at least 1 argument');
        }
        return node.args.map((a) => toDisplayString(evalAst(a, scope))).join('');
      }

      if (fnLower === 'len' || fnLower === 'length') {
        if (node.args.length !== 1) {
          throw new FormulaError('len() requires 1 argument');
        }
        const v = evalAst(node.args[0], scope);
        if (Array.isArray(v)) return v.length;
        return toDisplayString(v).length;
      }

      if (fnLower === 'round') {
        if (node.args.length < 1 || node.args.length > 2) {
          throw new FormulaError('round(number, precision?) takes 1 or 2 arguments');
        }
        const num = toStrictNumber(evalAst(node.args[0], scope), 'round()');
        const places =
          node.args.length === 2
            ? Math.max(0, Math.min(10, Math.trunc(toStrictNumber(evalAst(node.args[1], scope), 'round()'))))
            : 0;
        const factor = Math.pow(10, places);
        return Math.round(num * factor) / factor;
      }

      if (fnLower === 'floor') {
        if (node.args.length !== 1) throw new FormulaError('floor() requires 1 argument');
        return Math.floor(toStrictNumber(evalAst(node.args[0], scope), 'floor()'));
      }

      if (fnLower === 'ceil') {
        if (node.args.length !== 1) throw new FormulaError('ceil() requires 1 argument');
        return Math.ceil(toStrictNumber(evalAst(node.args[0], scope), 'ceil()'));
      }

      if (fnLower === 'abs') {
        if (node.args.length !== 1) throw new FormulaError('abs() requires 1 argument');
        return Math.abs(toStrictNumber(evalAst(node.args[0], scope), 'abs()'));
      }

      if (fnLower === 'min' || fnLower === 'max') {
        if (node.args.length < 1) {
          throw new FormulaError(`${fnLower}() requires at least 1 argument`);
        }
        const nums = node.args.map((a) =>
          toStrictNumber(evalAst(a, scope), `${fnLower}()`)
        );
        return fnLower === 'min' ? Math.min(...nums) : Math.max(...nums);
      }

      if (fnLower === 'now') {
        if (node.args.length !== 0) {
          throw new FormulaError('now() takes no arguments');
        }
        return (scope.now ?? new Date()).toISOString();
      }

      if (fnLower === 'datebetween') {
        if (node.args.length !== 3) {
          throw new FormulaError('dateBetween(date1, date2, unit) requires 3 arguments');
        }
        const ms1 = parseDateMs(evalAst(node.args[0], scope), 'dateBetween');
        const ms2 = parseDateMs(evalAst(node.args[1], scope), 'dateBetween');
        const unit = toDisplayString(evalAst(node.args[2], scope)).trim().toLowerCase();
        const diffMs = ms1 - ms2;

        switch (unit) {
          case 'second':
          case 'seconds':
            return Math.trunc(diffMs / 1000);
          case 'minute':
          case 'minutes':
            return Math.trunc(diffMs / (1000 * 60));
          case 'hour':
          case 'hours':
            return Math.trunc(diffMs / (1000 * 60 * 60));
          case 'day':
          case 'days':
            return Math.trunc(diffMs / (1000 * 60 * 60 * 24));
          case 'week':
          case 'weeks':
            return Math.trunc(diffMs / (1000 * 60 * 60 * 24 * 7));
          case 'month':
          case 'months': {
            const d1 = new Date(ms1);
            const d2 = new Date(ms2);
            return (
              (d1.getUTCFullYear() - d2.getUTCFullYear()) * 12 +
              (d1.getUTCMonth() - d2.getUTCMonth())
            );
          }
          case 'year':
          case 'years': {
            const d1 = new Date(ms1);
            const d2 = new Date(ms2);
            return d1.getUTCFullYear() - d2.getUTCFullYear();
          }
          default:
            throw new FormulaError(`Unsupported dateBetween unit "${unit}"`);
        }
      }

      if (fnLower === 'lower') {
        if (node.args.length !== 1) throw new FormulaError('lower() requires 1 argument');
        return toDisplayString(evalAst(node.args[0], scope)).toLowerCase();
      }
      if (fnLower === 'upper') {
        if (node.args.length !== 1) throw new FormulaError('upper() requires 1 argument');
        return toDisplayString(evalAst(node.args[0], scope)).toUpperCase();
      }
      if (fnLower === 'format') {
        if (node.args.length !== 1) throw new FormulaError('format() requires 1 argument');
        return toDisplayString(evalAst(node.args[0], scope));
      }
      if (fnLower === 'tonumber') {
        if (node.args.length !== 1) throw new FormulaError('toNumber() requires 1 argument');
        return toStrictNumber(evalAst(node.args[0], scope), 'toNumber()');
      }

      throw new FormulaError(`Unknown function "${fn}()"`);
    }
  }
}

export function evaluateFormulaExpression(
  expression: string | undefined,
  scope: FormulaEvalScope
): FormulaEvalResult {
  const trimmed = (expression ?? '').trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  try {
    const ast = parseFormulaAst(trimmed);
    const value = evalAst(ast, scope);
    return { ok: true, value };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: msg };
  }
}

/**
 * Evaluates a `formula` property for a specific database row, supporting references to
 * regular columns, relations, rollups, and other formulas (with circular dependency protection).
 */
export function evaluateRowFormula(params: {
  row: DatabaseRow;
  formulaProp: DatabasePropertySchema;
  currentPageId?: string;
  currentDb: DatabaseData;
  registry?: Map<string, DatabaseRegistryEntry>;
  visitedFormulaIds?: Set<string>;
  now?: Date;
}): FormulaEvalResult {
  const {
    row,
    formulaProp,
    currentPageId,
    currentDb,
    registry,
    visitedFormulaIds = new Set<string>(),
    now,
  } = params;

  if (visitedFormulaIds.has(formulaProp.id)) {
    return { ok: false, error: 'Circular formula reference' };
  }
  const nextVisited = new Set(visitedFormulaIds);
  nextVisited.add(formulaProp.id);

  const scope: FormulaEvalScope = {
    now,
    getProperty: (name: string): FormulaValue => {
      const target =
        currentDb.properties.find((p) => p.name === name) ??
        currentDb.properties.find(
          (p) => p.name.trim().toLowerCase() === name.trim().toLowerCase()
        );
      if (!target) {
        throw new FormulaError(`Unknown property "${name}"`);
      }

      if (target.type === 'formula') {
        const sub = evaluateRowFormula({
          row,
          formulaProp: target,
          currentPageId,
          currentDb,
          registry,
          visitedFormulaIds: nextVisited,
          now,
        });
        if (!sub.ok) {
          throw new FormulaError(sub.error);
        }
        return sub.value;
      }

      if (target.type === 'rollup') {
        return computeRollupValue({
          row,
          rollupProp: target,
          currentPageId,
          currentDb,
          registry,
        });
      }

      if (target.type === 'relation') {
        const ids = Array.isArray(row.values[target.id])
          ? (row.values[target.id] as string[])
          : [];
        const targetDb = resolveTargetDatabase(
          target.relationConfig?.targetPageId,
          currentPageId,
          currentDb,
          registry
        );
        if (!targetDb) return ids;
        return ids.map((id) => {
          const tr = targetDb.rows.find((r) => r.id === id);
          return tr ? getRowTitle(tr, targetDb.properties) : id;
        });
      }

      const raw = row.values[target.id];
      return raw === undefined ? null : raw;
    },
  };

  return evaluateFormulaExpression(formulaProp.formulaExpression, scope);
}

export function formulaResultToCellValue(res: FormulaEvalResult): DatabaseCellValue {
  if (!res.ok) return null;
  return res.value;
}
