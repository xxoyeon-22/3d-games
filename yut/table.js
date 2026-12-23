import { Party } from '../shared/party.js'
import * as R from './rules.js'
export class Table extends Party {
  TEAMS = true; FILL = true
  get RULES() { return R.RULES } get MAX() { return R.MAX } get MOVE() { return /^(t|m[0-3],\d{1,2})$/ }
  replay(before, moves) { return R.replay(before, moves) }
  begin(n) { return { n, rule: this.rule, first: Math.floor(this.random() * n) } }
  bot(st) { return R.ai(st) }
  roll(m) { return m === 't' ? 't' + R.sticks(this.random).join('') : m }
}
