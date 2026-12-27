const form = document.querySelector("#birthday-form");
const nameInput = document.querySelector("#name");
const birthdayInput = document.querySelector("#birthday");
const displayName = document.querySelector("#display-name");
const daysEl = document.querySelector("#days");
const hoursEl = document.querySelector("#hours");
const minutesEl = document.querySelector("#minutes");
const secondsEl = document.querySelector("#seconds");
const nextDateEl = document.querySelector("#next-date");
const turningAgeEl = document.querySelector("#turning-age");
const ageNoteEl = document.querySelector("#age-note");
const weekdayEl = document.querySelector("#weekday");
const seasonNoteEl = document.querySelector("#season-note");
const progressLabel = document.querySelector("#progress-label");
const progressBar = document.querySelector("#progress-bar");
const progressNote = document.querySelector("#progress-note");
const livedDaysEl = document.querySelector("#lived-days");
const milestoneCopy = document.querySelector("#milestone-copy");
const liveStatus = document.querySelector("#live-status");
const shareButton = document.querySelector("#share-button");
const celebrateButton = document.querySelector("#celebrate-button");
const resetButton = document.querySelector("#reset-button");
const canvas = document.querySelector("#confetti");
const ctx = canvas.getContext("2d");

const STORAGE_KEY = "birthday-counter-profile-v1";
const THEME_KEY = "birthday-counter-theme-v1";
const DAY = 24 * 60 * 60 * 1000;
let profile = { name: "Birthday star", birthday: "1995-01-01" };
let confettiPieces = [];
let confettiFrame = null;

function localDate(year, month, day) {
  return new Date(year, month, day, 0, 0, 0, 0);
}

function nextBirthday(birth, now) {
  const month = birth.getMonth();
  const day = birth.getDate();
  let year = now.getFullYear();
  let candidate = localDate(year, month, day);

  if (month === 1 && day === 29) {
    while (candidate.getMonth() !== 1 || candidate.getDate() !== 29 || candidate <= now) {
      year += 1;
      candidate = localDate(year, month, day);
    }
    return candidate;
  }

  if (candidate <= now) candidate = localDate(year + 1, month, day);
  return candidate;
}

function previousBirthday(birth, upcoming) {
  const month = birth.getMonth();
  const day = birth.getDate();
  let year = upcoming.getFullYear() - 1;
  let candidate = localDate(year, month, day);

  if (month === 1 && day === 29) {
    while (candidate.getMonth() !== 1 || candidate.getDate() !== 29) {
      year -= 1;
      candidate = localDate(year, month, day);
    }
  }
  return candidate;
}

function parseBirthday(value) {
  const [year, month, day] = value.split("-").map(Number);
  return localDate(year, month - 1, day);
}

function seasonFor(month) {
  if ([11, 0, 1].includes(month)) return "A winter celebration";
  if ([2, 3, 4].includes(month)) return "A spring celebration";
  if ([5, 6, 7].includes(month)) return "A summer celebration";
  return "An autumn celebration";
}

function plural(value, word) {
  return `${value} ${word}${value === 1 ? "" : "s"}`;
}

function updateCountdown() {
  const now = new Date();
  const birth = parseBirthday(profile.birthday);
  const today = localDate(now.getFullYear(), now.getMonth(), now.getDate());
  const isBirthday = today.getMonth() === birth.getMonth() && today.getDate() === birth.getDate();
  const upcoming = isBirthday ? today : nextBirthday(birth, now);
  const difference = Math.max(0, upcoming.getTime() - now.getTime());
  const days = Math.floor(difference / DAY);
  const hours = Math.floor((difference % DAY) / (60 * 60 * 1000));
  const minutes = Math.floor((difference % (60 * 60 * 1000)) / (60 * 1000));
  const seconds = Math.floor((difference % (60 * 1000)) / 1000);
  const turningAge = upcoming.getFullYear() - birth.getFullYear();
  const previous = previousBirthday(birth, upcoming);
  const progress = Math.min(100, Math.max(0, ((now - previous) / (upcoming - previous)) * 100));
  const livedDays = Math.floor((today - birth) / DAY);

  displayName.textContent = profile.name;
  daysEl.textContent = String(days).padStart(3, "0");
  hoursEl.textContent = String(hours).padStart(2, "0");
  minutesEl.textContent = String(minutes).padStart(2, "0");
  secondsEl.textContent = String(seconds).padStart(2, "0");
  turningAgeEl.textContent = turningAge > 0 ? turningAge.toLocaleString() : "New!";
  ageNoteEl.textContent = turningAge > 0 ? "years young" : "first birthday";
  weekdayEl.textContent = upcoming.toLocaleDateString(undefined, { weekday: "long" });
  seasonNoteEl.textContent = seasonFor(upcoming.getMonth());
  progressLabel.textContent = `${Math.round(progress)}% complete`;
  progressBar.style.width = `${progress}%`;
  progressNote.textContent = `${Math.max(0, days)} days remain in this trip around the sun.`;
  livedDaysEl.textContent = livedDays > 0 ? `${livedDays.toLocaleString()} days` : "today";
  milestoneCopy.textContent = livedDays > 0
    ? `That’s about ${Math.floor(livedDays / 7).toLocaleString()} weeks of stories, surprises, and ordinary moments worth keeping.`
    : "A brand-new story is just beginning.";

  const dateText = upcoming.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  nextDateEl.textContent = isBirthday ? `Happy birthday, ${profile.name}! Today is the day.` : `Next celebration: ${dateText}`;
  document.body.classList.toggle("birthday-mode", isBirthday);
  liveStatus.textContent = `${plural(days, "day")}, ${plural(hours, "hour")}, ${plural(minutes, "minute")}, and ${plural(seconds, "second")} until ${profile.name}'s birthday.`;
}

function saveProfile(nextProfile, shouldCelebrate = true) {
  profile = nextProfile;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  updateCountdown();
  if (shouldCelebrate) launchConfetti(150);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!birthdayInput.value) return;
  const birthday = parseBirthday(birthdayInput.value);
  if (birthday > new Date()) {
    birthdayInput.setCustomValidity("Birthday cannot be in the future.");
    birthdayInput.reportValidity();
    return;
  }
  birthdayInput.setCustomValidity("");
  saveProfile({
    name: nameInput.value.trim() || "Birthday star",
    birthday: birthdayInput.value,
  });
  document.querySelector("#countdown").scrollIntoView({ behavior: "smooth", block: "center" });
});

birthdayInput.addEventListener("input", () => birthdayInput.setCustomValidity(""));

document.querySelectorAll(".theme-dot").forEach((button) => {
  button.addEventListener("click", () => {
    const theme = button.dataset.theme;
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
    document.querySelectorAll(".theme-dot").forEach((dot) => {
      const active = dot === button;
      dot.classList.toggle("active", active);
      dot.setAttribute("aria-pressed", String(active));
    });
  });
});

shareButton.addEventListener("click", async () => {
  const text = `${displayName.textContent}'s birthday is in ${daysEl.textContent} days, ${hoursEl.textContent} hours, ${minutesEl.textContent} minutes, and ${secondsEl.textContent} seconds!`;
  try {
    await navigator.clipboard.writeText(text);
    shareButton.textContent = "Copied!";
  } catch {
    shareButton.textContent = "Copy unavailable";
  }
  window.setTimeout(() => (shareButton.textContent = "Copy countdown"), 1800);
});

celebrateButton.addEventListener("click", () => launchConfetti(180));

resetButton.addEventListener("click", () => {
  localStorage.removeItem(STORAGE_KEY);
  profile = { name: "Birthday star", birthday: "1995-01-01" };
  nameInput.value = "";
  birthdayInput.value = "";
  updateCountdown();
  form.scrollIntoView({ behavior: "smooth", block: "center" });
  nameInput.focus({ preventScroll: true });
});

function resizeCanvas() {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = window.innerWidth * ratio;
  canvas.height = window.innerHeight * ratio;
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function launchConfetti(count) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  resizeCanvas();
  const colors = ["#ff5f6d", "#ffcc5c", "#80d6cf", "#ffffff", "#8f72d8"];
  confettiPieces.push(...Array.from({ length: count }, () => ({
    x: window.innerWidth * (0.2 + Math.random() * 0.6),
    y: window.innerHeight * 0.2,
    vx: (Math.random() - 0.5) * 13,
    vy: -4 - Math.random() * 9,
    gravity: 0.16 + Math.random() * 0.12,
    rotation: Math.random() * Math.PI,
    spin: (Math.random() - 0.5) * 0.3,
    size: 5 + Math.random() * 8,
    color: colors[Math.floor(Math.random() * colors.length)],
    life: 120 + Math.random() * 80,
  })));
  if (!confettiFrame) confettiFrame = requestAnimationFrame(drawConfetti);
}

function drawConfetti() {
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  confettiPieces = confettiPieces.filter((piece) => piece.life > 0 && piece.y < window.innerHeight + 30);
  confettiPieces.forEach((piece) => {
    piece.vy += piece.gravity;
    piece.x += piece.vx;
    piece.y += piece.vy;
    piece.rotation += piece.spin;
    piece.life -= 1;
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.rotation);
    ctx.globalAlpha = Math.min(1, piece.life / 30);
    ctx.fillStyle = piece.color;
    ctx.fillRect(-piece.size / 2, -piece.size / 3, piece.size, piece.size * 0.65);
    ctx.restore();
  });
  if (confettiPieces.length) confettiFrame = requestAnimationFrame(drawConfetti);
  else {
    confettiFrame = null;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  }
}

function load() {
  const savedTheme = localStorage.getItem(THEME_KEY) || "berry";
  const themeButton = document.querySelector(`[data-theme="${savedTheme}"]`) || document.querySelector('[data-theme="berry"]');
  themeButton.click();

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.birthday && /^\d{4}-\d{2}-\d{2}$/.test(saved.birthday)) {
      profile = { name: saved.name || "Birthday star", birthday: saved.birthday };
      nameInput.value = saved.name || "";
      birthdayInput.value = saved.birthday;
    }
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }
  birthdayInput.max = new Date().toISOString().slice(0, 10);
  updateCountdown();
  window.setInterval(updateCountdown, 1000);
}

window.addEventListener("resize", resizeCanvas);
load();
