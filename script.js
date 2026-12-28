const PROGRESS_KEY = "birthday-sudoku-progress-v1";

const PUZZLES = {
  easy: {
    puzzle: "530070000600195000098000060800060003400803001700020006060000280000419005000080079",
    solution: "534678912672195348198342567859761423426853791713924856961537284287419635345286179",
    points: 100,
  },
  medium: {
    puzzle: "000260701680070090190004500820100040004602900050003028009300074040050036703018000",
    solution: "435269781682571493197834562826195347374682915951743628519326874248957136763418259",
    points: 175,
  },
  hard: {
    puzzle: "000000907000420180000705026100904000050000040000507009920108000034059000507000000",
    solution: "462831957795426183381795426173984265659312748248567319926178534834259671517643892",
    points: 275,
  },
};

const defaultProgress = { tokens: 0 };

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const board = $("#sudoku-board");
const message = $("#game-message");
const difficulty = $("#difficulty");
let progress = readStorage(PROGRESS_KEY, defaultProgress);
try {
  const savedProgress = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
  if (!Object.hasOwn(savedProgress, "tokens")) progress.tokens = Number(progress.cleared) || 0;
} catch {
  progress.tokens = Number(progress.tokens) || 0;
}
progress.tokens = Number(progress.tokens) || 0;
let puzzle = "";
let solution = "";
let entries = Array(81).fill("");
let selected = null;
let hintsRemaining = 3;
let startTime = Date.now();
let timerId;
let completed = false;
let confettiFrame;

function readStorage(key, fallback) {
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(key) || "{}") };
  } catch {
    return { ...fallback };
  }
}

function saveProgress() {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // The game still works when browser storage is unavailable.
  }
}

function shuffledPuzzle(level) {
  const base = PUZZLES[level];
  const digits = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
  const shuffle = (values) => {
    const result = [...values];
    for (let i = result.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  };
  const shuffledDigits = shuffle(digits);
  const rowOrder = shuffle([0, 1, 2]).flatMap((band) => shuffle([0, 1, 2]).map((row) => band * 3 + row));
  const columnOrder = shuffle([0, 1, 2]).flatMap((stack) => shuffle([0, 1, 2]).map((column) => stack * 3 + column));
  const transpose = Math.random() > 0.5;
  const map = Object.fromEntries(digits.map((digit, index) => [digit, shuffledDigits[index]]));
  const transform = (value) => rowOrder.flatMap((row) => columnOrder.map((column) => {
    const digit = value[transpose ? column * 9 + row : row * 9 + column];
    return digit === "0" ? "0" : map[digit];
  })).join("");
  return { puzzle: transform(base.puzzle), solution: transform(base.solution) };
}

function startNewGame() {
  const next = shuffledPuzzle(difficulty.value);
  puzzle = next.puzzle;
  solution = next.solution;
  entries = [...puzzle].map((digit) => (digit === "0" ? "" : digit));
  selected = null;
  hintsRemaining = 3;
  completed = false;
  startTime = Date.now();
  $("#hints-left").textContent = "3 left";
  $("#hint-button").disabled = false;
  message.textContent = "Type 1–9, use your phone keypad, or tap a number below.";
  renderBoard();
  updateStats();
}

function renderBoard() {
  board.replaceChildren();
  entries.forEach((value, index) => {
    const cell = document.createElement("input");
    const row = Math.floor(index / 9) + 1;
    const column = (index % 9) + 1;
    cell.type = "text";
    cell.inputMode = "numeric";
    cell.pattern = "[1-9]*";
    cell.maxLength = 1;
    cell.autocomplete = "off";
    cell.spellcheck = false;
    cell.className = "cell";
    cell.dataset.index = index;
    cell.value = value;
    cell.setAttribute("role", "gridcell");
    cell.setAttribute("aria-label", `Row ${row}, column ${column}${value ? `, ${value}` : ", empty"}`);
    cell.setAttribute("aria-selected", String(index === selected));
    if (puzzle[index] !== "0") {
      cell.classList.add("given");
      cell.readOnly = true;
    } else if (value) {
      cell.classList.add("entered");
    }
    cell.addEventListener("focus", () => selectCell(index));
    cell.addEventListener("click", () => selectCell(index));
    cell.addEventListener("input", (event) => {
      selected = index;
      const digit = event.target.value.replace(/[^1-9]/g, "").slice(-1);
      if (digit) placeNumber(digit);
      else eraseSelected();
    });
    board.append(cell);
  });
  updateHighlights();
}

function selectCell(index) {
  selected = index;
  updateHighlights();
}

function isPeer(a, b) {
  const rowA = Math.floor(a / 9);
  const rowB = Math.floor(b / 9);
  const colA = a % 9;
  const colB = b % 9;
  return rowA === rowB || colA === colB || (Math.floor(rowA / 3) === Math.floor(rowB / 3) && Math.floor(colA / 3) === Math.floor(colB / 3));
}

function updateHighlights() {
  const selectedValue = selected === null ? "" : entries[selected];
  $$(".cell").forEach((cell, index) => {
    cell.classList.toggle("selected", index === selected);
    cell.classList.toggle("peer", selected !== null && index !== selected && isPeer(index, selected));
    cell.classList.toggle("same-number", Boolean(selectedValue) && index !== selected && entries[index] === selectedValue);
    cell.setAttribute("aria-selected", String(index === selected));
  });
}

function placeNumber(number) {
  if (completed) return;
  if (selected === null || puzzle[selected] !== "0") {
    message.textContent = "Choose an empty square first.";
    return;
  }
  const cell = board.children[selected];
  if (solution[selected] !== String(number)) {
    cell.value = entries[selected];
    cell.classList.add("conflict");
    message.textContent = "Not quite — that number breaks the puzzle. Try another.";
    setTimeout(() => cell.classList.remove("conflict"), 450);
    return;
  }
  entries[selected] = String(number);
  cell.value = number;
  cell.classList.add("entered", "correct");
  cell.setAttribute("aria-label", `${cell.getAttribute("aria-label").replace(", empty", "")}, ${number}`);
  message.textContent = "Nice placement. Keep the logic flowing.";
  updateHighlights();
  if (entries.every(Boolean)) completePuzzle();
}

function eraseSelected() {
  if (selected === null || puzzle[selected] !== "0" || completed) {
    message.textContent = "Select one of your filled squares to erase it.";
    return;
  }
  entries[selected] = "";
  const cell = board.children[selected];
  cell.value = "";
  cell.classList.remove("entered", "correct", "conflict");
  message.textContent = "Square cleared.";
  updateHighlights();
}

function useHint() {
  if (completed || hintsRemaining <= 0) return;
  let target = selected !== null && puzzle[selected] === "0" && !entries[selected] ? selected : null;
  if (target === null) {
    const blanks = entries.map((value, index) => (!value && puzzle[index] === "0" ? index : null)).filter((index) => index !== null);
    target = blanks[Math.floor(Math.random() * blanks.length)];
  }
  if (target === undefined || target === null) return;
  selected = target;
  entries[target] = solution[target];
  hintsRemaining -= 1;
  renderBoard();
  board.children[target].classList.add("correct");
  $("#hints-left").textContent = `${hintsRemaining} left`;
  $("#hint-button").disabled = hintsRemaining === 0;
  message.textContent = "A birthday hint landed in the highlighted square.";
  if (entries.every(Boolean)) completePuzzle();
}

function checkBoard() {
  if (completed) return;
  const remaining = entries.filter((value) => !value).length;
  if (remaining === 0) completePuzzle();
  else message.textContent = `${remaining} square${remaining === 1 ? "" : "s"} left. Everything placed so far is correct.`;
}

function completePuzzle() {
  if (completed) return;
  completed = true;
  progress.tokens += 1;
  saveProgress();
  $$(".cell").forEach((cell) => cell.classList.add("solved"));
  message.textContent = "Puzzle cleared! +1 token. Loading the next board…";
  updateStats();
  launchConfetti(85);
  setTimeout(startNewGame, 1600);
}

function updateStats() {
  $("#token-count").textContent = progress.tokens;
  $("#puzzle-number").textContent = String(progress.tokens + 1).padStart(2, "0");
}

function tickTimer() {
  if (completed) return;
  const elapsed = Math.floor((Date.now() - startTime) / 1000);
  const minutes = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const seconds = String(elapsed % 60).padStart(2, "0");
  $("#puzzle-time").textContent = `${minutes}:${seconds}`;
}

function moveSelection(key) {
  if (selected === null) selected = 0;
  const row = Math.floor(selected / 9);
  const col = selected % 9;
  if (key === "ArrowUp") selected = ((row + 8) % 9) * 9 + col;
  if (key === "ArrowDown") selected = ((row + 1) % 9) * 9 + col;
  if (key === "ArrowLeft") selected = row * 9 + ((col + 8) % 9);
  if (key === "ArrowRight") selected = row * 9 + ((col + 1) % 9);
  updateHighlights();
  board.children[selected]?.focus();
}

function launchConfetti(count = 100) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  cancelAnimationFrame(confettiFrame);
  const canvas = $("#confetti");
  const context = canvas.getContext("2d");
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = innerWidth * ratio;
  canvas.height = innerHeight * ratio;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  const colors = ["#ef5f55", "#f7c85b", "#8ac9b5", "#8c83c6", "#ffffff"];
  const pieces = Array.from({ length: count }, () => ({
    x: Math.random() * innerWidth,
    y: -20 - Math.random() * innerHeight * 0.35,
    size: 5 + Math.random() * 8,
    speed: 2 + Math.random() * 4,
    sway: Math.random() * 2 - 1,
    rotation: Math.random() * Math.PI,
    spin: Math.random() * 0.2 - 0.1,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));
  const started = performance.now();
  function draw(now) {
    context.clearRect(0, 0, innerWidth, innerHeight);
    pieces.forEach((piece) => {
      piece.y += piece.speed;
      piece.x += Math.sin(piece.y / 35) * piece.sway;
      piece.rotation += piece.spin;
      context.save();
      context.translate(piece.x, piece.y);
      context.rotate(piece.rotation);
      context.fillStyle = piece.color;
      context.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
      context.restore();
    });
    if (now - started < 4200 && pieces.some((piece) => piece.y < innerHeight + 30)) confettiFrame = requestAnimationFrame(draw);
    else context.clearRect(0, 0, innerWidth, innerHeight);
  }
  confettiFrame = requestAnimationFrame(draw);
}

$$('[data-number]').forEach((button) => button.addEventListener("click", () => placeNumber(button.dataset.number)));
$("#erase-button").addEventListener("click", eraseSelected);
$("#hint-button").addEventListener("click", useHint);
$("#check-button").addEventListener("click", checkBoard);
$("#new-game").addEventListener("click", startNewGame);
difficulty.addEventListener("change", startNewGame);

document.addEventListener("keydown", (event) => {
  if (event.target?.matches?.(".cell")) {
    if (event.key.startsWith("Arrow")) {
      event.preventDefault();
      moveSelection(event.key);
    }
    return;
  }
  if (/^[1-9]$/.test(event.key)) placeNumber(event.key);
  else if (event.key === "Backspace" || event.key === "Delete" || event.key === "0") eraseSelected();
  else if (event.key.startsWith("Arrow")) {
    event.preventDefault();
    moveSelection(event.key);
  }
});

updateStats();
startNewGame();
timerId = setInterval(tickTimer, 1000);

window.addEventListener("beforeunload", () => {
  clearInterval(timerId);
});
