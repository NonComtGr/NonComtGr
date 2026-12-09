/* 卡牌描述/实际效果一致性回归校验（纯 Node，无第三方依赖）
 * 运行：node tests/card-desc-regression.js
 * 校验：运行时 effects/upgrade 数值、siteDesc/siteDescUp 文案、
 *       data.js 源码中的 CARD_LINES token 与站点池 line，并检测旧值回退。
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const DATA = path.join(__dirname, '..', 'js', 'data.js');
const src = fs.readFileSync(DATA, 'utf8');
const sandbox = { console, Math, Date, window: {} };
vm.createContext(sandbox);
vm.runInContext(src, sandbox);
const D = sandbox.SPIRE_DATA;

function vals(obj) {
  const out = [];
  (function walk(x) {
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) return x.forEach(walk);
    if (typeof x.v === 'number' && isFinite(x.v)) out.push(x.v);
    Object.keys(x).forEach(k => {
      if (k !== 'v' && x[k] && typeof x[k] === 'object') walk(x[k]);
    });
  })(obj);
  return out;
}
function hasNums(text, nums) {
  return nums.every(n => new RegExp('(^|[^0-9])' + n + '([^0-9]|$)').test(String(text)));
}

const CASES = [
  { char: 'silent', name: '华丽收场', nums: [60], up: [75], token: '华丽收场|A|R|0|finale60~finale75', old: 'finale50~finale60', line: '仅当抽牌堆为空时可打出，对所有敌人造成 60 点伤害。~仅当抽牌堆为空时可打出，对所有敌人造成 75 点伤害。|' },
  { char: 'regent', name: '所向无敌', nums: [10], up: [13], token: '所向无敌|S|R|1|invincible10~invincible13', old: 'invincible9~invincible12', line: '获得 10 格挡，置于抽牌堆顶，回合结束自动打出。~获得 13 格挡，置于抽牌堆顶，回合结束自动打出。|' },
  { char: 'iron', name: '势不可当', nums: [6], up: [8], token: '势不可当|P|R|2|@blk:a6~@blk:a8', old: '@blk:a5~@blk:a7', line: '每当获得格挡：造成 6 点伤害。~每当获得格挡：造成 8 点伤害。|' },
  { char: 'silent', name: '飞镖', nums: [5], up: [7], token: '飞镖|A|U|2|flech5~flech7', old: 'flech4~flech6', line: '造成 5 点伤害，手牌每有一张技能牌 +5。~造成 7 点伤害，手牌每有一张技能牌 +7。|' },
  { char: 'defect', name: '弹幕齐射', nums: [5], up: [7], token: '弹幕齐射|A|C|1|perOrbA5~perOrbA7', old: 'perOrbA4~perOrbA6', line: '每个充能球造成 5 伤害。~每个充能球造成 7 伤害。|' },
  { char: 'necro', name: '雕琢打击', nums: [9], up: [12], token: '雕琢打击|A|C|1|sculpt9~sculpt12', old: 'sculpt8~sculpt11', line: '造成 9 伤害，给 1 张手牌添加虚无。~造成 12 伤害，给 1 张手牌添加虚无。|' },
  { char: 'necro', name: '厄运之衣', nums: [3], up: [4], token: '厄运之衣|P|U|1|@doom:b3~@doom:b4', old: '@doom:b2~@doom:b3', line: '每当施加末日：获得 3 点格挡。~每当施加末日：获得 4 点格挡。|' },
  { char: 'necro', name: '死亡之舞', nums: [4], up: [6], token: '死亡之舞|P|U|1|@any2:b4~@any2:b6', old: '@any2:b3~@any2:b4', line: '每当打出 2 张牌：获得 4 点格挡。~每当打出 2 张牌：获得 6 点格挡。|' },
  { char: 'regent', name: '创世之柱', nums: [2], up: [3], token: '创世之柱|P|U|1|@create:b2~@create:b3', old: '@create:b3~@create:b4', line: '每当生成牌：获得 2 点格挡。~每当生成牌：获得 3 点格挡。|' },
  { char: 'necro', name: '榨取', nums: [25, 5], up: [30, 6], token: '榨取|A|R|3|osty25;squeeze5~osty30;squeeze6', old: 'osty30;squeeze5~osty31;squeeze6', line: '奥斯蒂造成 25 点伤害。牌组每有 1 奥斯蒂攻击牌 +5。~奥斯蒂造成 30 点伤害。牌组每有 1 奥斯蒂攻击牌 +6。|' },
  { char: 'necro', name: '出击', nums: [6], up: [9], token: '出击|A|U|1|unleash6~unleash9', old: 'unleash7~unleash10', line: '奥斯蒂造成 6+其当前生命 伤害。~奥斯蒂造成 9+其当前生命 伤害。|' },
];

let pass = 0, fail = 0;
for (const c of CASES) {
  const errs = [];
  const card = D.cards[c.char] && D.cards[c.char].find(x => x.name === c.name);
  if (!card) errs.push('卡牌不存在');
  else {
    if (!hasNums(vals(card.effects), c.nums)) errs.push('effects 数值 ' + JSON.stringify(vals(card.effects)));
    if (!hasNums(vals(card.upgrade), c.up)) errs.push('upgrade 数值 ' + JSON.stringify(vals(card.upgrade)));
    if (!hasNums(card.siteDesc, c.nums)) errs.push('siteDesc 文案 ' + card.siteDesc);
    if (!hasNums(card.siteDescUp, c.up)) errs.push('siteDescUp 文案 ' + card.siteDescUp);
  }
  if (!src.includes(c.token)) errs.push('CARD_LINES token 缺失');
  if (src.includes(c.old)) errs.push('旧值回退 ' + c.old);
  if (!src.includes('line:"' + c.line + '"')) errs.push('站点池 line 文本缺失');
  if (errs.length) { fail++; console.log('[FAIL] ' + c.name + '：' + errs.join('；')); }
  else { pass++; console.log('[PASS] ' + c.name + '：效果/描述/源码均一致'); }
}
console.log('\n结果：' + pass + '/' + CASES.length + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
