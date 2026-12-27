const STORAGE_KEY = "tasks";
const VALID_TAGS = ["work", "personal", "urgent", "study"];

let tasks = load();
let currentFilter = "all";
let searchQuery = "";
let selectedTag = "work";
let editingId = null;
let lastDeletedSnapshot = null;
let toastTimer = null;

const form = document.getElementById("todo-form");
const input = document.getElementById("todo-input");
const searchInput = document.getElementById("search-input");
const list = document.getElementById("todo-list");
const countEl = document.getElementById("task-count");
const progressBadge = document.getElementById("progress-badge");
const momentumBadge = document.getElementById("momentum-badge");
const progressFill = document.getElementById("progress-fill");
const statTotalEl = document.getElementById("stat-total");
const statActiveEl = document.getElementById("stat-active");
const statDoneEl = document.getElementById("stat-done");
const emptyStateEl = document.getElementById("empty-state");
const emptyMessageEl = document.getElementById("empty-message");
const filterButtons = document.querySelectorAll(".filter-btn");
const tagButtons = document.querySelectorAll(".tag-option");
const clearCompletedBtn = document.getElementById("clear-completed");
const toastEl = document.getElementById("toast");
const toastTextEl = document.getElementById("toast-text");
const toastUndoBtn = document.getElementById("toast-undo");
const confettiCanvas = document.getElementById("confetti-canvas");

/**
 * Load tasks from localStorage, safely handling missing or corrupted data.
 */
function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item) =>
          item &&
          typeof item === "object" &&
          typeof item.id === "number" &&
          typeof item.text === "string" &&
          typeof item.done === "boolean"
      )
      .map((item) => ({
        ...item,
        tag: VALID_TAGS.includes(item.tag) ? item.tag : "work",
      }));
  } catch (err) {
    return [];
  }
}

/**
 * Save the current tasks array to localStorage as JSON.
 */
function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function createId() {
  const now = Date.now();
  const maxExisting = tasks.reduce((max, t) => (t.id > max ? t.id : max), 0);
  return now > maxExisting ? now : maxExisting + 1;
}

function getFilteredTasks() {
  const query = searchQuery.trim().toLowerCase();
  return tasks.filter((t) => {
    if (currentFilter === "active" && t.done) return false;
    if (currentFilter === "done" && !t.done) return false;
    if (query && !t.text.toLowerCase().includes(query)) return false;
    return true;
  });
}

function showUndoToast(message, snapshot) {
  lastDeletedSnapshot = snapshot;
  toastTextEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
    lastDeletedSnapshot = null;
  }, 4500);
}

/**
 * Launch a lightweight confetti burst when all tasks are completed.
 */
function launchConfetti() {
  const ctx = confettiCanvas.getContext("2d");
  if (!ctx) return;

  confettiCanvas.width = window.innerWidth;
  confettiCanvas.height = window.innerHeight;

  const colors = ["#6366f1", "#ec4899", "#06b6d4", "#10b981", "#f59e0b"];
  const pieces = Array.from({ length: 65 }, () => ({
    x: confettiCanvas.width * (0.25 + Math.random() * 0.5),
    y: confettiCanvas.height * 0.25,
    vx: (Math.random() - 0.5) * 10,
    vy: -Math.random() * 8 - 2,
    size: 5 + Math.random() * 5,
    color: colors[Math.floor(Math.random() * colors.length)],
    life: 75 + Math.random() * 25,
  }));

  function tick() {
    ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    let alive = false;
    pieces.forEach((p) => {
      if (p.life <= 0) return;
      alive = true;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.28;
      p.life -= 1;
      ctx.globalAlpha = Math.max(0, p.life / 90);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size * 0.65);
    });
    if (alive) {
      requestAnimationFrame(tick);
    } else {
      ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    }
  }

  requestAnimationFrame(tick);
}

function createSvgIcon(paths) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "15");
  svg.setAttribute("height", "15");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2.2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  paths.forEach((d) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
  });
  return svg;
}

function render() {
  list.innerHTML = "";
  const visibleTasks = getFilteredTasks();

  visibleTasks.forEach((task) => {
    const tag = VALID_TAGS.includes(task.tag) ? task.tag : "work";
    const li = document.createElement("li");
    li.className = task.done ? "todo-item done" : "todo-item";
    li.dataset.id = String(task.id);
    li.dataset.tag = tag;

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "todo-toggle";
    toggleBtn.dataset.action = "toggle";
    toggleBtn.setAttribute(
      "aria-label",
      `Mark "${task.text}" as ${task.done ? "active" : "completed"}`
    );
    if (task.done) {
      toggleBtn.appendChild(createSvgIcon(["M20 6L9 17l-5-5"]));
    }

    if (editingId === task.id) {
      const editInput = document.createElement("input");
      editInput.type = "text";
      editInput.className = "todo-edit-input";
      editInput.value = task.text;
      editInput.setAttribute("aria-label", "Edit task text");

      const commitEdit = () => {
        const updated = editInput.value.trim();
        editingId = null;
        if (updated && updated !== task.text) {
          tasks = tasks.map((t) => (t.id === task.id ? { ...t, text: updated } : t));
          save();
        }
        render();
      };

      editInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") commitEdit();
        if (e.key === "Escape") {
          editingId = null;
          render();
        }
      });
      editInput.addEventListener("blur", commitEdit);

      li.append(toggleBtn, editInput);
      list.append(li);
      setTimeout(() => {
        editInput.focus();
        editInput.select();
      }, 0);
      return;
    }

    const content = document.createElement("div");
    content.className = "todo-content";

    const label = document.createElement("span");
    label.className = "todo-text";
    label.textContent = task.text; // Safe against HTML injection

    const tagBadge = document.createElement("span");
    tagBadge.className = `task-tag ${tag}`;
    tagBadge.textContent = tag;

    content.append(label, tagBadge);

    const actions = document.createElement("div");
    actions.className = "item-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn-icon edit";
    editBtn.dataset.action = "edit";
    editBtn.setAttribute("aria-label", `Edit "${task.text}"`);
    editBtn.appendChild(
      createSvgIcon([
        "M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7",
        "M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"
      ])
    );

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn-icon delete";
    deleteBtn.dataset.action = "delete";
    deleteBtn.setAttribute("aria-label", `Delete "${task.text}"`);
    deleteBtn.appendChild(
      createSvgIcon([
        "M3 6h18",
        "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"
      ])
    );

    actions.append(editBtn, deleteBtn);
    li.append(toggleBtn, content, actions);
    list.append(li);
  });

  const total = tasks.length;
  const remaining = tasks.filter((t) => !t.done).length;
  const completed = total - remaining;
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100);

  countEl.textContent = `${remaining} ${remaining === 1 ? "task" : "tasks"} left`;
  progressBadge.textContent = `${percent}% done`;
  progressFill.style.width = `${percent}%`;
  statTotalEl.textContent = String(total);
  statActiveEl.textContent = String(remaining);
  statDoneEl.textContent = String(completed);
  clearCompletedBtn.disabled = completed === 0;

  if (total === 0) momentumBadge.textContent = "Ready to start";
  else if (percent === 100) momentumBadge.textContent = "All done! 🎉";
  else if (percent >= 50) momentumBadge.textContent = "Great momentum!";
  else momentumBadge.textContent = "Keep going!";

  emptyStateEl.hidden = visibleTasks.length > 0;
  if (visibleTasks.length === 0) {
    if (searchQuery.trim()) {
      emptyMessageEl.textContent = "No tasks match your search.";
    } else if (total === 0) {
      emptyMessageEl.textContent = "No tasks yet. Pick a category and add one above!";
    } else if (currentFilter === "active") {
      emptyMessageEl.textContent = "All caught up! No active tasks remaining.";
    } else {
      emptyMessageEl.textContent = "No completed tasks yet.";
    }
  }

  filterButtons.forEach((btn) => {
    const f = btn.dataset.filter;
    const count = f === "all" ? total : f === "active" ? remaining : completed;
    const label = f.charAt(0).toUpperCase() + f.slice(1);
    btn.textContent = `${label} (${count})`;
    btn.classList.toggle("active", f === currentFilter);
  });
}

tagButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    selectedTag = btn.dataset.tag;
    tagButtons.forEach((b) => b.classList.toggle("active", b === btn));
  });
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;

  tasks.push({ id: createId(), text, done: false, tag: selectedTag });
  input.value = "";
  save();
  render();
});

searchInput.addEventListener("input", (event) => {
  searchQuery = event.target.value;
  render();
});

list.addEventListener("click", (event) => {
  const actionEl = event.target.closest("[data-action]");
  if (!actionEl) return;

  const itemEl = actionEl.closest("li");
  if (!itemEl) return;

  const id = Number(itemEl.dataset.id);
  const action = actionEl.dataset.action;

  if (action === "toggle") {
    const wasDone = tasks.find((t) => t.id === id)?.done;
    tasks = tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
    save();
    render();
    if (!wasDone && tasks.length > 0 && tasks.every((t) => t.done)) {
      launchConfetti();
    }
  } else if (action === "edit") {
    editingId = id;
    render();
  } else if (action === "delete") {
    const snapshot = [...tasks];
    itemEl.classList.add("removing");
    setTimeout(() => {
      tasks = tasks.filter((t) => t.id !== id);
      save();
      render();
      showUndoToast("Task deleted", snapshot);
    }, 200);
  }
});

list.addEventListener("dblclick", (event) => {
  const textEl = event.target.closest(".todo-text");
  if (!textEl) return;
  const itemEl = textEl.closest("li");
  if (!itemEl) return;
  editingId = Number(itemEl.dataset.id);
  render();
});

filterButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    currentFilter = btn.dataset.filter;
    render();
  });
});

clearCompletedBtn.addEventListener("click", () => {
  const snapshot = [...tasks];
  tasks = tasks.filter((t) => !t.done);
  save();
  render();
  showUndoToast("Cleared completed tasks", snapshot);
});

toastUndoBtn.addEventListener("click", () => {
  if (!lastDeletedSnapshot) return;
  tasks = lastDeletedSnapshot;
  lastDeletedSnapshot = null;
  toastEl.hidden = true;
  clearTimeout(toastTimer);
  save();
  render();
});

document.addEventListener("keydown", (event) => {
  if (
    event.key === "/" &&
    document.activeElement !== input &&
    document.activeElement !== searchInput &&
    !document.activeElement.classList.contains("todo-edit-input")
  ) {
    event.preventDefault();
    input.focus();
  }
});

render();
