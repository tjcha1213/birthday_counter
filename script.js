const PROFILE_KEY = "birthday-counter-profile-v1";
const PROGRESS_KEY = "birthday-sudoku-progress-v1";
const GIFT_CODE = "7319";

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

const defaultProfile = { birthday: "1995-01-01" };
const defaultProgress = { tokens: 0, cleared: 0, score: 0, streak: 0, bestStreak: 0, codeClaimed: false };

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const board = $("#sudoku-board");
const message = $("#game-message");
const difficulty = $("#difficulty");
const settingsDialog = $("#settings-dialog");
const winDialog = $("#win-dialog");

let profile = readStorage(PROFILE_KEY, defaultProfile);
let progress = readStorage(PROGRESS_KEY, defaultProgress);
try {
  const savedProgress = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
  if (!Object.hasOwn(savedProgress, "tokens")) progress.tokens = Number(progress.cleared) || 0;
} catch {
  progress.tokens = Number(progress.tokens) || 0;
}
progress.tokens = Number(progress.tokens) || 0;
delete progress.giftSeen;
let puzzle = "";
let solution = "";
let entries = Array(81).fill("");
let selected = null;
let hintsRemaining = 3;
let mistakes = 0;
let startTime = Date.now();
let timerId;
let countdownId;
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

function startNewGame(resetStreak = false) {
  if (resetStreak && entries.some(Boolean) && !completed) {
    progress.streak = 0;
    saveProgress();
  }
  const next = shuffledPuzzle(difficulty.value);
  puzzle = next.puzzle;
  solution = next.solution;
  entries = [...puzzle].map((digit) => (digit === "0" ? "" : digit));
  selected = null;
  hintsRemaining = 3;
  mistakes = 0;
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
    mistakes += 1;
    progress.score = Math.max(0, progress.score - 2);
    saveProgress();
    updateStats();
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
  const elapsed = Math.floor((Date.now() - startTime) / 1000);
  const base = PUZZLES[difficulty.value].points;
  const bonus = Math.max(0, 120 - elapsed) + hintsRemaining * 10;
  const earned = Math.max(25, base + bonus - mistakes * 5);
  progress.tokens += 1;
  progress.cleared += 1;
  progress.streak += 1;
  progress.bestStreak = Math.max(progress.bestStreak, progress.streak);
  progress.score += earned;
  saveProgress();
  $$(".cell").forEach((cell) => cell.classList.add("solved"));
  const revealedIndex = Math.min(progress.cleared, GIFT_CODE.length) - 1;
  const revealedText = progress.cleared <= GIFT_CODE.length
    ? ` Code digit ${revealedIndex + 1} is ${GIFT_CODE[revealedIndex]}.`
    : "";
  message.textContent = `Puzzle cleared! +1 token and +${earned} points.${revealedText}`;
  updateStats();
  launchConfetti(progress.cleared === GIFT_CODE.length ? 170 : 85);
  setTimeout(() => startNewGame(false), progress.cleared <= GIFT_CODE.length ? 2200 : 1600);
  if (progress.cleared === GIFT_CODE.length) {
    setTimeout(() => $("#code-input").focus(), 2250);
  }
}

function updateStats() {
  $("#token-count").textContent = progress.tokens;
  $("#cleared-count").textContent = progress.cleared;
  $("#score").textContent = progress.score.toLocaleString();
  $("#best-streak").textContent = progress.bestStreak;
  $("#puzzle-number").textContent = String(progress.cleared + 1).padStart(2, "0");

  const revealed = Math.min(progress.cleared, GIFT_CODE.length);
  const remaining = GIFT_CODE.length - revealed;
  $("#gift-progress-label").textContent = `${revealed} of ${GIFT_CODE.length} code pieces found`;
  $("#gift-progress-bar").style.width = `${(revealed / GIFT_CODE.length) * 100}%`;
  $("#gift-status").textContent = progress.codeClaimed
    ? "Gift unlocked!"
    : remaining === 0
      ? "Code ready to enter"
      : `${remaining} puzzle${remaining === 1 ? "" : "s"} to reveal the code`;
  $("#gift-icon").textContent = progress.codeClaimed ? "🎉" : "🎁";

  $$('[data-code-slot]').forEach((slot, index) => {
    const isRevealed = index < revealed;
    slot.textContent = isRevealed ? GIFT_CODE[index] : "?";
    slot.classList.toggle("revealed", isRevealed);
  });

  const codeReady = revealed === GIFT_CODE.length && !progress.codeClaimed;
  $("#code-input").disabled = !codeReady;
  $("#redeem-code").disabled = !codeReady;
  if (progress.codeClaimed) {
    $("#code-input").value = GIFT_CODE;
    $("#code-message").textContent = "Code accepted. The birthday gift is unlocked.";
  } else if (codeReady) {
    $("#code-message").textContent = "All digits found. Enter the complete code to unlock the gift.";
  } else {
    $("#code-message").textContent = `Solve puzzle ${revealed + 1} to reveal digit ${revealed + 1}.`;
    $("#code-input").value = "";
  }
}

function redeemCode(event) {
  event.preventDefault();
  const entered = $("#code-input").value.replace(/\D/g, "").slice(0, GIFT_CODE.length);
  $("#code-input").value = entered;
  if (progress.cleared < GIFT_CODE.length) {
    $("#code-message").textContent = "Reveal every digit before entering the code.";
    return;
  }
  if (entered !== GIFT_CODE) {
    $("#code-message").textContent = "That code does not match. Check the revealed digits and try again.";
    $("#code-input").select();
    return;
  }
  progress.codeClaimed = true;
  saveProgress();
  updateStats();
  launchConfetti(190);
  setTimeout(showWin, 350);
}

function filterCodeInput(event) {
  event.target.value = event.target.value.replace(/\D/g, "").slice(0, GIFT_CODE.length);
  if (event.target.value) {
    $("#code-message").textContent = `${event.target.value.length} of ${GIFT_CODE.length} digits entered.`;
  }
}

function tickTimer() {
  if (completed) return;
  const elapsed = Math.floor((Date.now() - startTime) / 1000);
  const minutes = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const seconds = String(elapsed % 60).padStart(2, "0");
  $("#puzzle-time").textContent = `${minutes}:${seconds}`;
}

function nextBirthday(dateString) {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(dateString || "") ? dateString : defaultProfile.birthday;
  const [year, month, day] = safeDate.split("-").map(Number);
  const now = new Date();
  let targetYear = now.getFullYear();
  const build = (candidateYear) => {
    if (month === 2 && day === 29 && new Date(candidateYear, 1, 29).getMonth() !== 1) return new Date(candidateYear, 1, 28, 23, 59, 59);
    return new Date(candidateYear, month - 1, day, 0, 0, 0);
  };
  let target = build(targetYear);
  if (target.getTime() <= now.getTime()) target = build(++targetYear);
  return { target, birthYear: year };
}

function updateCountdown() {
  const { target } = nextBirthday(profile.birthday);
  const difference = Math.max(0, target.getTime() - Date.now());
  const days = Math.floor(difference / 86400000);
  const hours = Math.floor((difference / 3600000) % 24);
  const minutes = Math.floor((difference / 60000) % 60);
  const seconds = Math.floor((difference / 1000) % 60);
  $("#days").textContent = String(days).padStart(3, "0");
  $("#hours").textContent = String(hours).padStart(2, "0");
  $("#minutes").textContent = String(minutes).padStart(2, "0");
  $("#seconds").textContent = String(seconds).padStart(2, "0");
  $("#deadline-date").textContent = target.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

function showSettings() {
  $("#birthday").value = profile.birthday;
  settingsDialog.showModal();
}

function saveBirthday(event) {
  event.preventDefault();
  const birthday = $("#birthday").value;
  if (!birthday) return;
  profile = { birthday };
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Keep the selected date for this session when storage is unavailable.
  }
  settingsDialog.close();
  updateCountdown();
  launchConfetti(45);
}

function showWin() {
  $("#win-cleared").textContent = progress.tokens;
  $("#win-score").textContent = progress.score.toLocaleString();
  $("#win-message").textContent = "Code accepted. Your birthday present is unlocked.";
  winDialog.showModal();
}

async function copyScore() {
  const text = `I earned ${progress.tokens} Birthday Sudoku token${progress.tokens === 1 ? "" : "s"} by clearing ${progress.cleared} puzzle${progress.cleared === 1 ? "" : "s"}! Can you beat me? ${location.href}`;
  try {
    await navigator.clipboard.writeText(text);
    $("#share-button").textContent = "Score copied!";
  } catch {
    $("#share-button").textContent = "Copy unavailable";
  }
  setTimeout(() => { $("#share-button").textContent = "Copy score"; }, 1800);
}

function resetProgress() {
  if (!confirm("Reset every token, solved puzzle, score, and streak on this device?")) return;
  progress = { ...defaultProgress };
  saveProgress();
  startNewGame(false);
  updateStats();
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
$("#new-game").addEventListener("click", () => startNewGame(true));
difficulty.addEventListener("change", () => startNewGame(true));
$("#settings-button").addEventListener("click", showSettings);
$("#close-settings").addEventListener("click", () => settingsDialog.close());
$("#birthday-form").addEventListener("submit", saveBirthday);
$("#code-form").addEventListener("submit", redeemCode);
$("#code-input").addEventListener("input", filterCodeInput);
$("#share-button").addEventListener("click", copyScore);
$("#reset-progress").addEventListener("click", resetProgress);
$("#close-win").addEventListener("click", () => winDialog.close());
$("#keep-playing").addEventListener("click", () => winDialog.close());

document.addEventListener("keydown", (event) => {
  if (settingsDialog.open || winDialog.open) return;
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

updateCountdown();
updateStats();
startNewGame(false);
timerId = setInterval(tickTimer, 1000);
countdownId = setInterval(updateCountdown, 1000);

window.addEventListener("beforeunload", () => {
  clearInterval(timerId);
  clearInterval(countdownId);
});
