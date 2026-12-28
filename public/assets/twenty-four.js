import {MODES,display,equals24,solve,stepText,calculate,hand,merge,deal,encode24,decode24,pack} from './games/twenty-rules.js';
import {share,seconds} from './games/duel.js';

const STORAGE_KEY='db-24-mode';
const modeSwitch = document.getElementById('mode-switch');
const gameRules = document.getElementById('game-rules');
const tiles = document.getElementById('numbers');
const operators = document.getElementById('operators');
const prompt = document.getElementById('selection-prompt');
const result = document.getElementById('result');
const undo = document.getElementById('undo');
const hint = document.getElementById('hint');
const next = document.getElementById('next');
const seal = document.getElementById('win-seal');
const moves = document.getElementById('moves');

const remainingByMode = { basic: [], advanced: [] };
const currentByMode = { basic: -1, advanced: -1 };
const history = [];
let mode = resolveInitialMode();
let cards = [];
let selected = [];
let feedback = '';
let hintShown = false;
let mergedIndex = -1;

function resolveInitialMode() {
  const param = new URLSearchParams(window.location.search).get('mode');
  if (param === 'basic' || param === 'advanced') return param;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'basic' || saved === 'advanced') return saved;
  } catch (_) {}
  return 'basic';
}

function syncModeUI() {
  const config = MODES[mode];
  if (gameRules) gameRules.textContent = config.rules;
  if (modeSwitch) {
    for (const radio of modeSwitch.querySelectorAll('input[name="game-mode"]')) {
      radio.checked = radio.value === mode;
    }
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch (_) {}
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('mode', mode);
    window.history.replaceState(null, '', url);
  } catch (_) {}
}

function render() {
  const allowFractions = MODES[mode].allowFractions;
  const finished = cards.length === 1;
  const won = finished && equals24(cards[0].value);
  tiles.replaceChildren(...cards.map((card, index) => {
    const button = document.createElement('button');
    const order = selected.indexOf(index);
    const value = display(card.value);
    button.type = 'button';
    button.dataset.index = index;
    button.textContent = value;
    button.disabled = finished;
    button.setAttribute('aria-pressed', String(order !== -1));
    if (order !== -1) {
      button.dataset.order = order + 1;
      button.setAttribute('aria-label', value + '，第 ' + (order + 1) + ' 张');
    }
    if (index === mergedIndex) button.classList.add('merged');
    return button;
  }));

  const [left, right] = selected.map(index => cards[index]);
  operators.hidden = !right;
  if (right) {
    for (const button of operators.children) {
      const op = button.dataset.op;
      const value = calculate(left.value, op, right.value, allowFractions);
      button.disabled = !value;
      button.querySelector('span').textContent = stepText(left.value, op, right.value);
      if (value) {
        button.querySelector('strong').textContent = '= ' + display(value);
      } else if (op === '/' && right.value[0] === 0) {
        button.querySelector('strong').textContent = '除数为 0';
      } else {
        button.querySelector('strong').textContent = '不能整除';
      }
    }
  }

  prompt.textContent = finished ? '剩下 1 张牌' : right ? '选择合并结果' :
    left ? '已选 ' + display(left.value) + '，再选一张牌' : '先选两张牌';
  undo.disabled = !history.length;
  hint.disabled = won;
  hint.textContent = hintShown ? '看答案' : '提示';
  next.classList.toggle('primary', won);
  seal.hidden = !won;
  moves.replaceChildren(...history.map(move => {
    const li = document.createElement('li');
    li.textContent = move.label;
    return li;
  }));
  result.textContent = won ? '凑成 24！' : finished && !feedback ?
    '算到了 ' + display(cards[0].value) + '。撤销一步，再试试看。' : feedback;
}

function clearSelection() {
  selected = [];
  feedback = '';
  hintShown = false;
  mergedIndex = -1;
}

function nextPuzzle() {
  if (race) return;
  const puzzles = MODES[mode].puzzles;
  const remaining = remainingByMode[mode];
  const current = currentByMode[mode];
  if (!remaining.length) {
    remaining.push(...puzzles.map((_, i) => i).filter(i => i !== current));
  }
  const [picked] = remaining.splice(Math.floor(Math.random() * remaining.length), 1);
  currentByMode[mode] = picked;
  cards = hand(puzzles[picked]);
  history.length = 0;
  clearSelection();
  render();
}

if (modeSwitch) {
  modeSwitch.addEventListener('change', event => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.name !== 'game-mode') return;
    if (target.value !== 'basic' && target.value !== 'advanced') return;
    if (target.value === mode) return;
    if (modeSwitch.disabled) return;
    mode = target.value;
    if (race) return;
    syncModeUI();
    nextPuzzle();
  });
}

tiles.addEventListener('click', event => {
  const tile = event.target.closest('button[data-index]');
  if (!tile || tile.disabled) return;
  const index = Number(tile.dataset.index);
  if (selected.includes(index)) selected = selected.filter(item => item !== index);
  else selected = selected.length === 2 ? [index] : [...selected, index];
  feedback = '';
  hintShown = false;
  mergedIndex = -1;
  render();
  if (event.detail === 0) tiles.children[index].focus();
});

operators.addEventListener('click', event => {
  const button = event.target.closest('button[data-op]');
  if (!button || button.disabled || selected.length !== 2) return;
  const [left, right] = selected.map(index => cards[index]);
  const op = button.dataset.op;
  const value = calculate(left.value, op, right.value, MODES[mode].allowFractions);
  if (!value) return;
  const index = Math.min(...selected);
  const move=pack(left.id,op,right.id);
  const merged=merge(cards,move,mode);
  history.push({cards,label:merged.label,move});
  cards=merged.cards;
  if (started && cards.length===1 && equals24(cards[0].value)) {
    paths.push(history.map(h=>h.move));
    return paths.length===5 ? complete() : loadQuestion();
  }
  clearSelection();
  mergedIndex = index;
  render();
  if (event.detail === 0) (cards.length === 1 ? (race ? undo : next) : tiles.children[index]).focus();
});

undo.addEventListener('click', () => {
  if (!history.length) return;
  cards = history.pop().cards;
  clearSelection();
  render();
  if (!history.length && document.activeElement === undo) tiles.firstElementChild.focus();
});

next.addEventListener('click', nextPuzzle);

hint.addEventListener('click', () => {
  if (race) return;
  const solution = solve(cards, MODES[mode].allowFractions);
  if (!solution) {
    feedback = '这条路凑不到 24，撤销一步再试试。';
  } else if (hintShown) {
    feedback = solution.expression.slice(1, -1) + ' = 24';
  } else {
    feedback = '下一步可以先算 ' + solution.firstStep + '。';
    hintShown = true;
  }
  mergedIndex = -1;
  render();
});


const $=id=>document.getElementById(id);
let race=false, started=0, away=false, paths=[], questions, seed, opponent, interval;
function label(r) {
  return seconds(r.ms)+(r.away?' · 曾切出':'');
}
function selectRace(active) {
  clearInterval(interval);
  started=0;
  race=active;
  $('practice').setAttribute('aria-pressed',String(!race));
  $('race').setAttribute('aria-pressed',String(race));
  $('table').hidden=race;
  $('intro').hidden=!race;
  $('finish').hidden=$('timer').hidden=true;
  hint.hidden=next.hidden=race;
  modeSwitch.disabled=race && !!opponent;
  if (race) {
    if (opponent) mode=opponent.mode;
    gameRules.textContent=opponent?'朋友的用时 '+label(opponent)+'。同样五题，点击开始计时。':'连解五题，比总用时。撤销不停表，切出会标记。';
    for (const radio of modeSwitch.querySelectorAll('input')) radio.checked=radio.value===mode;
  } else {
    opponent=null;
    const url=new URL(location.href);
    url.searchParams.delete('duel');
    window.history.replaceState(null,'',url);
    syncModeUI();
    nextPuzzle();
  }
}
function loadQuestion() {
  cards=hand(questions[paths.length].numbers);
  history.length=0;
  clearSelection();
  render();
  clock();
}
function clock() {
  $('timer').textContent='第 '+(paths.length+1)+' / 5 题　'+seconds(Date.now()-started)+(away?' · 曾切出':'');
}
function complete() {
  const ms=Math.max(1,Date.now()-started);
  started=0;
  clearInterval(interval);
  const token=encode24({mode,seed,ms,away,paths});
  const me=decode24(token);
  $('table').hidden=$('timer').hidden=true;
  $('finish').hidden=false;
  gameRules.textContent='五题完成 · '+MODES[mode].label+' · 用时自报';
  const grid=$('comparison');
  grid.replaceChildren();
  function cell(text,tag='p') {
    const el=document.createElement(tag);
    el.textContent=text;
    grid.append(el);
  }
  grid.classList.toggle('paired',!!opponent);
  cell('我　'+label(me),'b');
  if (opponent) cell('朋友　'+label(opponent),'b');
  questions.forEach(({numbers},i)=>{
    cell('第 '+(i+1)+' 题　'+numbers.join('  ·  '),'h3');
    cell(me.steps[i].join('\n'));
    if (opponent) cell(opponent.steps[i].join('\n'));
  });
  share($('share'),'24 点 · 五题竞速战书',MODES[mode].label+' · '+label(me),location.origin+'/twenty-four?duel='+token);
}
$('practice').onclick=()=>{ if (race) selectRace(false); };
$('race').onclick=()=>{ if (!race) selectRace(true); };
$('again').onclick=()=>selectRace(true);
$('begin').onclick=()=>{
  seed=opponent?.seed??crypto.getRandomValues(new Uint32Array(1))[0];
  questions=deal(mode,seed);
  paths=[];
  away=false;
  modeSwitch.disabled=true;
  $('intro').hidden=true;
  $('table').hidden=$('timer').hidden=false;
  gameRules.textContent='每张牌用一次。按点击顺序做减法或除法。';
  started=Date.now();
  interval=setInterval(clock,100);
  loadQuestion();
};
document.addEventListener('visibilitychange',()=>{ if (started && document.hidden) away=true; });
const params=new URLSearchParams(location.search);
if (params.has('duel')) {
  try {
    if (params.getAll('duel').length!==1) throw Error();
    opponent=decode24(params.get('duel'));
    selectRace(true);
  } catch { selectRace(false); result.textContent='战书无效，已回到自由练习。'; }
} else selectRace(false);
