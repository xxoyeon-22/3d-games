import { Party } from '../shared/party.js'
import * as R from './rules.js'
export class Table extends Party {
  get RULES() { return R.RULES } get MAX() { return R.MAX } get MOVE() { return /^[rs]\d{1,2}$/ }
  replay(before, moves) { return R.replay(before, moves) }
  begin(n) { return { n, rule: this.rule, first: Math.floor(this.random() * n) } }
  bot(st) { return R.ai(st) }
  roll(m) { return m[0] === 'r' ? `${m}:${Array.from({ length: 5 }, () => 1 + Math.floor(this.random() * 6)).join('')}` : m }
}
