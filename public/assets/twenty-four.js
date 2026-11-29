(() => {
  const MODES = {
    basic: {
      label: '初版',
      allowFractions: false,
      rules: '每次选两张牌，合成一张。当前为初版（纯整数运算，仅允许整除、不出现分数），让最后一张牌等于 24。',
      puzzles: [
        [1, 2, 3, 4], [2, 2, 6, 6], [2, 3, 4, 5], [2, 5, 5, 9],
        [3, 4, 6, 8], [1, 2, 7, 8], [2, 2, 3, 9], [2, 3, 5, 7],
        [3, 5, 7, 9], [4, 5, 6, 7], [1, 3, 7, 9], [2, 4, 6, 8],
        [3, 3, 6, 6], [3, 4, 4, 8], [4, 4, 8, 8], [1, 2, 6, 9],
        [2, 3, 6, 9], [2, 4, 7, 8], [3, 5, 6, 8], [1, 4, 6, 8],
        [3, 6, 6, 9], [4, 6, 6, 8], [1, 2, 4, 8], [2, 3, 4, 6]
      ]
    },
    advanced: {
      label: '进阶版',
      allowFractions: true,
      rules: '每次选两张牌，合成一张。当前为进阶版（允许分数运算，含经典高难题），让最后一张牌等于 24。',
      puzzles: [
        [1, 3, 4, 6], [3, 3, 8, 8], [1, 5, 5, 5], [4, 4, 7, 7],
        [1, 6, 6, 8], [1, 4, 5, 6], [3, 3, 7, 7], [2, 2, 6, 6],
        [1, 2, 3, 4], [2, 3, 4, 5], [2, 5, 5, 9], [3, 4, 6, 8],
        [1, 2, 7, 8], [2, 2, 3, 9], [2, 3, 5, 7], [3, 5, 7, 9],
        [4, 5, 6, 7], [1, 3, 7, 9]
      ]
    }
  };

  const symbols = { '+': '+', '-': '−', '*': '×', '/': '÷' };
  const STORAGE_KEY = 'db-24-mode';

  function simplify(numerator, denominator) {
    let a = Math.abs(numerator);
    let b = Math.abs(denominator);
    while (b) [a, b] = [b, a % b];
    const divisor = denominator < 0 ? -a : a;
    return [numerator / divisor, denominator / divisor];
  }

  function calculate([a, b], op, [c, d], allowFractions) {
    switch (op) {
      case '+': return simplify(a * d + b * c, b * d);
      case '-': return simplify(a * d - b * c, b * d);
      case '*': return simplify(a * c, b * d);
      case '/': {
        if (c === 0) return null;
        const result = simplify(a * d, b * c);
        if (!allowFractions && result[1] !== 1) return null;
        return result;
      }
    }
  }

  const display = ([n, d]) => d === 1 ? String(n) : n + '/' + d;
  const equals24 = ([n, d]) => n === 24 * d;
  const stepText = (left, op, right) => display(left) + ' ' + symbols[op] + ' ' + display(right);

  function solve(cards, allowFractions, firstStep = '') {
    if (cards.length === 1) {
      return equals24(cards[0].value) ? { firstStep, expression: cards[0].expression } : null;
    }
    for (const [i, left] of cards.entries()) {
      for (const [j, right] of cards.entries()) {
        if (i === j) continue;
        const rest = cards.filter((_, index) => index !== i && index !== j);
        for (const op of Object.keys(symbols)) {
          const value = calculate(left.value, op, right.value, allowFractions);
          if (!value) continue;
          const expression = '(' + left.expression + symbols[op] + right.expression + ')';
          const solution = solve(
            [...rest, { value, expression }],
            allowFractions,
            firstStep || stepText(left.value, op, right.value)
          );
          if (solution) return solution;
        }
      }
    }
    return null;
  }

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
    const puzzles = MODES[mode].puzzles;
    const remaining = remainingByMode[mode];
    const current = currentByMode[mode];
    if (!remaining.length) {
      remaining.push(...puzzles.map((_, i) => i).filter(i => i !== current));
    }
    const [picked] = remaining.splice(Math.floor(Math.random() * remaining.length), 1);
    currentByMode[mode] = picked;
    cards = puzzles[picked].map(number => ({ value: [number, 1], expression: String(number) }));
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
      mode = target.value;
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
    history.push({ cards, label: stepText(left.value, op, right.value) + ' = ' + display(value) });
    cards = cards.filter((_, position) => !selected.includes(position));
    cards.splice(index, 0, { value, expression: '(' + left.expression + symbols[op] + right.expression + ')' });
    clearSelection();
    mergedIndex = index;
    render();
    if (event.detail === 0) (cards.length === 1 ? next : tiles.children[index]).focus();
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

  syncModeUI();
  nextPuzzle();
})();
