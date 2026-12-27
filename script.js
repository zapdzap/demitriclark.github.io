document.documentElement.classList.add("js");

// Fade elements in the first time they scroll into view
const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add("visible");
    revealObserver.unobserve(entry.target);
  });
}, { threshold: 0.15 });

document.querySelectorAll(".reveal").forEach((el) => revealObserver.observe(el));

// The memory cells on the Diagnostic AI card switch off one by one, last to first
document.querySelectorAll(".cells i").forEach((cell, i, cells) => {
  cell.style.setProperty("--turn", cells.length - 1 - i);
});

// Count a number up the first time it is fully in view: slow at first, then faster and faster
const COUNT_TIME = 1600;  // milliseconds
const COUNT_START = 0.7;  // size of the number at 0, compared with its full size

function countUp(heading) {
  const number = heading.querySelector(".count");
  const total = Number(number.dataset.total);
  const start = performance.now();

  function step(now) {
    const progress = Math.min(Math.max(now - start, 0) / COUNT_TIME, 1);
    number.textContent = Math.round((total + 1) ** progress - 1).toLocaleString("en-US");
    number.style.scale = COUNT_START + (1 - COUNT_START) * progress ** 3;
    if (progress < 1) {
      requestAnimationFrame(step);
    } else {
      number.style.minWidth = "";
      heading.classList.replace("counting", "landed"); // starts the bounce
    }
  }

  requestAnimationFrame(step);
}

const countObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    countUp(entry.target);
    countObserver.unobserve(entry.target);
  });
}, { threshold: 1 });

if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  // Wait for the font so the space held for the finished number is the right width
  document.fonts.ready.then(() => {
    document.querySelectorAll(".count-up").forEach((heading) => {
      const number = heading.querySelector(".count");
      heading.setAttribute("aria-label", heading.textContent);
      number.dataset.total = number.textContent.replace(/\D/g, "");
      number.style.minWidth = `${number.offsetWidth / parseFloat(getComputedStyle(number).fontSize)}em`;
      number.textContent = "0";
      number.style.scale = COUNT_START;
      heading.classList.add("counting");
      countObserver.observe(heading);
    });
  });
}

// Highlight the nav link for the section crossing the middle of the screen
const navLinks = document.querySelectorAll("nav ul a");

const sectionObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    navLinks.forEach((link) => {
      if (link.hash === `#${entry.target.id}`) {
        link.setAttribute("aria-current", "true");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  });
}, { rootMargin: "-50% 0px -50% 0px" });

document.querySelectorAll("section").forEach((section) => sectionObserver.observe(section));

// Swap a video's picture for the YouTube player when clicked, so nothing loads from YouTube before that
document.querySelectorAll("[data-video]").forEach((link) => {
  link.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return; // open YouTube in a new tab as usual
    event.preventDefault();
    const player = document.createElement("iframe");
    player.src = `https://www.youtube-nocookie.com/embed/${link.dataset.video}?autoplay=1&rel=0`;
    player.title = "Video player";
    player.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    player.referrerPolicy = "strict-origin-when-cross-origin";
    link.replaceWith(player);
    player.focus();
  });
});

// Contact form: turn the answers into an email draft in the visitor's own email app
const noteForm = document.querySelector(".note-form");

function draftLink(form) {
  const answers = Object.fromEntries(new FormData(form));
  const details = [
    ["Name", answers.name],
    ["Email", answers.email],
    ["Company", answers.company],
  ].filter(([, value]) => value.trim()).map(([label, value]) => `${label}: ${value.trim()}`);
  const body = [answers.message.trim(), details.join("\r\n")].filter(Boolean).join("\r\n\r\n");
  const subject = answers.subject.trim() || answers.topic;
  return `${form.getAttribute("action")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

noteForm.addEventListener("submit", (event) => {
  event.preventDefault();
  location.href = draftLink(noteForm);
});

// The chosen topic is the subject unless the visitor writes their own
noteForm.addEventListener("change", () => {
  noteForm.elements.subject.placeholder = noteForm.elements.topic.value;
});

// Switch between light and dark, and remember the choice
const root = document.documentElement;
const themeToggle = document.querySelector(".theme-toggle");
const themeColor = document.querySelector('meta[name="theme-color"]');

function syncTheme() {
  themeToggle.setAttribute("aria-pressed", String(root.dataset.theme === "dark"));
  themeColor.content = getComputedStyle(root).getPropertyValue("--bg").trim();
}

themeToggle.addEventListener("click", () => {
  const theme = root.dataset.theme === "dark" ? "light" : "dark";
  root.dataset.theme = theme;
  try {
    localStorage.setItem("theme", theme);
  } catch {}
  syncTheme();
});

syncTheme();
