
const USERS = {
  MGR001: { password: "1234", name: "Manager", role: "manager" },
  EMP001: { password: "1234", name: "Employee 1", role: "user" },
  EMP002: { password: "1234", name: "Employee 2", role: "user" }
};

const STORAGE_KEY = "workIntelligenceTasks";
const SESSION_KEY = "workIntelligenceSession";
const DELETED_HISTORY_KEY = "workIntelligenceDeletedHistory";

let tasks = loadTasks();
let deletedHistory = loadDeletedHistory();
let currentUser = null;
let toastTimer;

const historySelection = new Set();

const $ = id => document.getElementById(id);

// STORAGE
function loadTasks() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function loadDeletedHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(DELETED_HISTORY_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveDeletedHistory() {
  localStorage.setItem(DELETED_HISTORY_KEY, JSON.stringify(deletedHistory));
}

// HELPERS
function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function today() {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000)
    .toISOString().slice(0, 10);
}

function formatDate(date) {
  if (!date) return "Not set";

  return new Date(date + "T00:00:00").toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function formatTime(date) {
  if (!date) return "Unknown time";

  return new Date(date).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function makeId() {
  return "id_" + Date.now() + "_" +
    Math.random().toString(36).slice(2, 9);
}

function normalizeTaskTitle(title) {
  return String(title || "").trim().replace(/\s+/g, " ").toLowerCase();
}

function isDuplicateTask(userId, title, plannedDate) {
  const normalizedTitle = normalizeTaskTitle(title);

  return tasks.some(task =>
    task.userId === userId &&
    normalizeTaskTitle(task.title) === normalizedTitle &&
    task.plannedDate === plannedDate
  );
}

// TIMELINE EVENT
function addTimeline(task, message) {
  if (!Array.isArray(task.timeline)) {
    task.timeline = [];
  }

  task.timeline.unshift({
    id: makeId(),
    message,
    by: `${currentUser.name} (${currentUser.id})`,
    at: new Date().toISOString()
  });
}

// Ensure old history events also have IDs
function migrateHistoryIds() {
  let tasksChanged = false;
  let deletedChanged = false;

  tasks.forEach(task => {
    if (!Array.isArray(task.timeline)) {
      task.timeline = [];
      tasksChanged = true;
    }

    task.timeline.forEach(event => {
      if (!event.id) {
        event.id = makeId();
        tasksChanged = true;
      }
    });
  });

  deletedHistory.forEach(event => {
    if (!event.id) {
      event.id = makeId();
      deletedChanged = true;
    }
  });

  if (tasksChanged) saveTasks();
  if (deletedChanged) saveDeletedHistory();
}

function showToast(message) {
  $("toast").textContent = message;
  $("toast").classList.remove("hidden");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    $("toast").classList.add("hidden");
  }, 2600);
}

function statusLabel(status) {
  const labels = {
    planned: "Planned",
    completed: "Completed",
    pending: "Pending",
    blocked: "Blocked",
    approved: "Approved",
    changes: "Changes requested"
  };

  return labels[status] || status;
}

function statusClass(status) {
  return "status-" + (status || "planned");
}

function isDelayed(task) {
  return task.status !== "completed" &&
    task.deadline &&
    task.deadline < today();
}

function taskStatus(task) {
  return isDelayed(task) ? "delayed" : task.status;
}

// TOAST AND UI
function taskCard(task, managerView = false) {
  const delayed = isDelayed(task);
  const status = taskStatus(task);

  let actions = "";

  if (!managerView) {
    actions = `
      <button class="action-btn"
        data-action="update"
        data-id="${escapeHTML(task.id)}">
        Update progress
      </button>

      <button class="action-btn danger"
        data-action="delete-user"
        data-id="${escapeHTML(task.id)}">
        Delete
      </button>`;
  } else if (task.status === "completed") {
    actions = `
      <button class="action-btn good"
        data-action="approve"
        data-id="${escapeHTML(task.id)}">
        Approve
      </button>

      <button class="action-btn"
        data-action="feedback"
        data-id="${escapeHTML(task.id)}">
        Request changes
      </button>`;
  }

  const blocker = task.blocker
    ? `<div class="warning-box"><strong>Blocker:</strong> ${escapeHTML(task.blocker)}</div>`
    : "";

  const feedback = task.feedback
    ? `<div class="feedback-box"><strong>Manager feedback:</strong> ${escapeHTML(task.feedback)}</div>`
    : "";

  return `
    <article class="task-card">
      <div class="task-top">
        <div>
          <h4>${escapeHTML(task.title)}</h4>
          <p>${escapeHTML(task.description || "No description provided")}</p>
        </div>

        <span class="status ${statusClass(status)}">
          ${statusLabel(status)}
        </span>
      </div>

      <div class="task-meta">
        ${managerView
          ? `<span>👤 ${escapeHTML(task.userName)} (${escapeHTML(task.userId)})</span>`
          : ""}

        <span>📅 Planned: ${formatDate(task.plannedDate)}</span>
        <span>⏰ Deadline: ${formatDate(task.deadline)}</span>
        <span>⌛ Estimate: ${escapeHTML(task.hours)} hours</span>
      </div>

      ${task.actualWork
        ? `<div class="feedback-box"><strong>Actual work:</strong> ${escapeHTML(task.actualWork)}</div>`
        : ""}

      ${blocker}
      ${feedback}

      ${delayed
        ? `<div class="warning-box">⚠️ Deadline crossed. This work is delayed.</div>`
        : ""}

      ${task.reviewStatus === "approved"
        ? `<div class="feedback-box">✓ Approved by manager</div>`
        : ""}

      <div class="task-actions">${actions}</div>
    </article>`;
}

function renderEmpty(message) {
  return `<div class="empty">${escapeHTML(message)}</div>`;
}

// LOGIN
$("togglePassword").addEventListener("click", () => {
  const field = $("loginPassword");
  const show = field.type === "password";

  field.type = show ? "text" : "password";
  $("togglePassword").textContent = show ? "Hide" : "Show";
});

$("loginForm").addEventListener("submit", event => {
  event.preventDefault();

  const id = $("loginId").value.trim().toUpperCase();
  const password = $("loginPassword").value;
  const user = USERS[id];

  if (!user || user.password !== password) {
    $("loginError").textContent = "Invalid Employee ID or password.";
    return;
  }

  currentUser = { id, ...user };
  sessionStorage.setItem(SESSION_KEY, id);

  $("loginError").textContent = "";
  openApp();
});

function openApp() {
  $("loginPage").classList.add("hidden");
  $("appPage").classList.remove("hidden");

  $("sidebarName").textContent = currentUser.name;
  $("sidebarRole").textContent =
    currentUser.role === "manager" ? "Manager" : currentUser.id;

  $("welcomeName").textContent = currentUser.name;
  $("sidebarAvatar").textContent = currentUser.name.charAt(0);
  $("topAvatar").textContent = currentUser.name.charAt(0);

  $("rolePill").textContent =
    currentUser.role === "manager" ? "Manager" : "Employee";

  $("todayText").textContent = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  });

  $("plannerNav").classList.toggle("hidden", currentUser.role !== "user");
  $("historyNav").classList.toggle("hidden", currentUser.role !== "manager");

  showPage("dashboard");
}

$("logoutBtn").addEventListener("click", () => {
  sessionStorage.removeItem(SESSION_KEY);
  currentUser = null;

  $("appPage").classList.add("hidden");
  $("loginPage").classList.remove("hidden");
  $("loginForm").reset();
});

// NAVIGATION
function showPage(page) {
  if (!currentUser) return;

  if (page === "planner" && currentUser.role !== "user") return;
  if (page === "history" && currentUser.role !== "manager") return;

  const pages = {
    dashboard: currentUser.role === "manager"
      ? "managerDashboard"
      : "userDashboard",
    planner: "plannerPage",
    history: "historyPage"
  };

  document.querySelectorAll(".page").forEach(el =>
    el.classList.add("hidden")
  );

  $(pages[page]).classList.remove("hidden");

  document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.page === page);
  });

  $("pageTitle").textContent = {
    dashboard: "Dashboard",
    planner: "Daily Work Planner",
    history: "Work History"
  }[page];

  if (page === "dashboard") {
    currentUser.role === "manager"
      ? renderManagerDashboard()
      : renderUserDashboard();
  }

  if (page === "planner") renderPlanner();
  if (page === "history") renderTimeline();
}

document.querySelectorAll(".nav-btn").forEach(btn => {
  btn.addEventListener("click", () => showPage(btn.dataset.page));
});

document.querySelectorAll("[data-goto]").forEach(btn => {
  btn.addEventListener("click", () => showPage(btn.dataset.goto));
});

// ADD DAILY PLAN
$("planForm").addEventListener("submit", event => {
  event.preventDefault();

  if (!currentUser || currentUser.role !== "user") return;

  const title = $("taskTitle").value.trim();
  const deadline = $("taskDeadline").value;
  const hours = Number($("taskHours").value);
  const plannedDate = today();

  if (!title || !deadline || !hours || hours <= 0) {
    showToast("Please enter valid task details.");
    return;
  }

  if (deadline < today()) {
    showToast("Deadline cannot be in the past.");
    return;
  }

  if (isDuplicateTask(currentUser.id, title, plannedDate)) {
    showToast("Duplicate task! This work is already in today's plan.");
    return;
  }

  const task = {
    id: makeId(),
    userId: currentUser.id,
    userName: currentUser.name,
    title,
    description: $("taskDescription").value.trim(),
    plannedDate,
    deadline,
    hours,
    status: "planned",
    actualWork: "",
    blocker: "",
    notes: "",
    feedback: "",
    reviewStatus: "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    timeline: []
  };

  tasks.unshift(task);

  addTimeline(task, "Work added to daily plan");

  saveTasks();

  $("planForm").reset();

  showToast("Work added to today's plan.");

  renderPlanner();
  renderUserDashboard();
});

// EMPLOYEE DASHBOARD
function myTasks() {
  return tasks.filter(task => task.userId === currentUser.id);
}

function todayTasksForUser() {
  return myTasks().filter(task => task.plannedDate === today());
}

function renderUserDashboard() {
  const list = todayTasksForUser();

  $("userPlanned").textContent = list.length;

  $("userCompleted").textContent =
    list.filter(t => t.status === "completed").length;

  $("userPending").textContent =
    list.filter(t => t.status === "pending" || t.status === "planned").length;

  $("userBlocked").textContent =
    list.filter(t => t.status === "blocked" || isDelayed(t)).length;

  $("userTodayTasks").innerHTML = list.length
    ? list.map(t => taskCard(t)).join("")
    : renderEmpty("You haven't added any work to today's plan yet.");
}

function renderPlanner() {
  if (!currentUser || currentUser.role !== "user") return;

  const list = todayTasksForUser();

  $("plannerTasks").innerHTML = list.length
    ? list.map(t => taskCard(t)).join("")
    : renderEmpty("No tasks planned for today. Add your first task above.");
}

// UPDATE PROGRESS
function openUpdateModal(taskId) {
  if (!currentUser || currentUser.role !== "user") return;

  const task = tasks.find(t =>
    t.id === taskId && t.userId === currentUser.id
  );

  if (!task) return;

  $("updateTaskId").value = task.id;
  $("updateStatus").value =
    task.status === "planned" ? "pending" : task.status;

  $("actualWork").value = task.actualWork || "";
  $("blockerReason").value = task.blocker || "";
  $("updateNotes").value = task.notes || "";

  $("updateModal").classList.remove("hidden");
}

$("closeModal").addEventListener("click", () =>
  $("updateModal").classList.add("hidden")
);

$("updateStatus").addEventListener("change", () => {
  if ($("updateStatus").value === "completed") {
    $("blockerReason").value = "";
  }
});

$("updateForm").addEventListener("submit", event => {
  event.preventDefault();

  if (!currentUser || currentUser.role !== "user") return;

  const task = tasks.find(t =>
    t.id === $("updateTaskId").value &&
    t.userId === currentUser.id
  );

  if (!task) return;

  const oldStatus = task.status;
  const newStatus = $("updateStatus").value;
  const actual = $("actualWork").value.trim();
  const blocker = $("blockerReason").value;
  const notes = $("updateNotes").value.trim();

  if ((newStatus === "blocked" || newStatus === "pending") && !blocker) {
    showToast("Please select a reason.");
    return;
  }

  task.status = newStatus;
  task.actualWork = actual;
  task.blocker = newStatus === "completed" ? "" : blocker;
  task.notes = notes;
  task.updatedAt = new Date().toISOString();
  task.reviewStatus = "";

  // Save status change only when status actually changes
  if (oldStatus !== newStatus) {
    addTimeline(
      task,
      `Work status changed from ${statusLabel(oldStatus)} to ${statusLabel(newStatus)}`
    );
  }

  if (blocker) {
    addTimeline(task, `Blocker reported: ${blocker}`);
  }

  if (actual) {
    addTimeline(task, "Actual work details submitted");
  }

  if (notes) {
    addTimeline(task, "Work update notes submitted");
  }

  saveTasks();

  $("updateModal").classList.add("hidden");
  $("updateForm").reset();

  showToast("Progress updated successfully.");

  renderPlanner();
  renderUserDashboard();
});

// MANAGER DASHBOARD
function filteredManagerTasks() {
  const filter = $("managerFilter").value;

  return tasks.filter(t =>
    filter === "all" || t.userId === filter
  );
}

function renderManagerDashboard() {
  if (!currentUser || currentUser.role !== "manager") return;

  const list = filteredManagerTasks();
  const todays = list.filter(t => t.plannedDate === today());

  $("mgrPlanned").textContent = todays.length;

  $("mgrCompleted").textContent =
    todays.filter(t => t.status === "completed").length;

  $("mgrPending").textContent =
    todays.filter(t => t.status === "pending" || t.status === "planned").length;

  $("mgrAlerts").textContent =
    todays.filter(t => t.status === "blocked" || isDelayed(t)).length;

  $("managerTasks").innerHTML = todays.length
    ? todays.map(t => taskCard(t, true)).join("")
    : renderEmpty("No employee work plans found for today.");

  const alerts = list.filter(t =>
    t.status === "blocked" || isDelayed(t)
  );

  $("managerAlertsList").innerHTML = alerts.length
    ? alerts.map(t => taskCard(t, true)).join("")
    : renderEmpty("No active blockers or delayed tasks.");
}

$("managerFilter").addEventListener("change", renderManagerDashboard);

// MANAGER APPROVAL
function approveTask(taskId) {
  if (!currentUser || currentUser.role !== "manager") return;

  const task = tasks.find(t => t.id === taskId);

  if (!task || task.status !== "completed") return;

  task.reviewStatus = "approved";
  task.feedback = "";
  task.updatedAt = new Date().toISOString();

  addTimeline(task, "Work approved by manager");

  saveTasks();

  showToast("Work approved.");
  renderManagerDashboard();
}

function openFeedbackModal(taskId) {
  if (!currentUser || currentUser.role !== "manager") return;

  const task = tasks.find(t => t.id === taskId);
  if (!task) return;

  $("feedbackTaskId").value = task.id;
  $("feedbackText").value = "";

  $("feedbackModal").classList.remove("hidden");
}

$("closeFeedback").addEventListener("click", () =>
  $("feedbackModal").classList.add("hidden")
);

$("feedbackForm").addEventListener("submit", event => {
  event.preventDefault();

  if (!currentUser || currentUser.role !== "manager") return;

  const task = tasks.find(t =>
    t.id === $("feedbackTaskId").value
  );

  const feedback = $("feedbackText").value.trim();

  if (!task || !feedback) return;

  task.feedback = feedback;
  task.reviewStatus = "changes";
  task.updatedAt = new Date().toISOString();

  addTimeline(task, `Manager requested changes: ${feedback}`);

  saveTasks();

  $("feedbackModal").classList.add("hidden");
  $("feedbackForm").reset();

  showToast("Feedback sent to employee.");
  renderManagerDashboard();
});

// EMPLOYEE DELETE - RETAIN HISTORY
function deleteTask(taskId) {
  if (!currentUser || currentUser.role !== "user") return;

  const index = tasks.findIndex(t =>
    t.id === taskId && t.userId === currentUser.id
  );

  if (index === -1) return;

  const task = tasks[index];

  if (!confirm("Are you sure you want to delete this work?")) return;

  const deletedAt = new Date().toISOString();

  const previousEvents = (task.timeline || []).map(item => ({
    ...item,
    id: item.id || makeId(),
    taskId: task.id,
    title: task.title,
    userId: task.userId,
    userName: task.userName
  }));

  const deletionRecord = {
    id: makeId(),
    taskId: task.id,
    title: task.title,
    userId: task.userId,
    userName: task.userName,
    message: "Task deleted by employee",
    by: `${currentUser.name} (${currentUser.id})`,
    at: deletedAt
  };

  deletedHistory.push(...previousEvents, deletionRecord);

  saveDeletedHistory();

  tasks.splice(index, 1);
  saveTasks();

  showToast("Work deleted. History retained.");

  renderPlanner();
  renderUserDashboard();
}

// ACTION HANDLING
document.addEventListener("click", event => {
  const button = event.target.closest("[data-action]");

  if (!button || !currentUser) return;

  const action = button.dataset.action;
  const id = button.dataset.id;

  if (action === "update" && currentUser.role === "user") {
    openUpdateModal(id);
  }

  if (action === "approve" && currentUser.role === "manager") {
    approveTask(id);
  }

  if (action === "feedback" && currentUser.role === "manager") {
    openFeedbackModal(id);
  }

  if (action === "delete-user" && currentUser.role === "user") {
    deleteTask(id);
  }
});

// HISTORY TOOLBAR
function setupHistoryToolbar() {
  const timelineList = $("timelineList");

  if (!timelineList) return;

  if ($("historyToolbar")) return;

  timelineList.insertAdjacentHTML("beforebegin", `
    <div class="history-toolbar" id="historyToolbar">
      <label class="history-select-all">
        <input type="checkbox" id="historySelectAll">
        Select all visible
      </label>

      <span id="historySelectedCount">0 selected</span>

      <button type="button"
        id="deleteSelectedHistory"
        class="history-delete-btn"
        disabled>
        Delete Selected
      </button>
    </div>
  `);
}

function updateHistorySelectionUI() {
  const count = historySelection.size;

  if ($("historySelectedCount")) {
    $("historySelectedCount").textContent = `${count} selected`;
  }

  if ($("deleteSelectedHistory")) {
    $("deleteSelectedHistory").disabled = count === 0;
  }

  const visibleCheckboxes = [
    ...document.querySelectorAll(".history-event-checkbox")
  ];

  const selectedVisible = visibleCheckboxes.filter(cb => cb.checked).length;

  if ($("historySelectAll")) {
    $("historySelectAll").checked =
      visibleCheckboxes.length > 0 &&
      selectedVisible === visibleCheckboxes.length;

    $("historySelectAll").indeterminate =
      selectedVisible > 0 &&
      selectedVisible < visibleCheckboxes.length;
  }
}

// MANAGER WORK HISTORY
function renderTimeline() {
  if (!currentUser || currentUser.role !== "manager") return;

  setupHistoryToolbar();
  migrateHistoryIds();

  let events = [];

  // Active task events
  tasks.forEach(task => {
    (task.timeline || []).forEach(item => {
      events.push({
        ...item,
        title: task.title,
        userName: task.userName,
        userId: task.userId,
        taskId: task.id,
        source: "active",
        selectionKey: `active|${task.id}|${item.id}`
      });
    });
  });

  // Deleted task events
  deletedHistory.forEach(item => {
    events.push({
      ...item,
      source: "deleted",
      selectionKey: `deleted|${item.id}`
    });
  });

  // Employee filter
  const employeeFilter = $("historyFilter").value;

  if (employeeFilter !== "all") {
    events = events.filter(item =>
      item.userId === employeeFilter
    );
  }

  // Action filter
  const actionFilter = $("historyActionFilter").value;

  events = events.filter(item => {
    const message = String(item.message || "").toLowerCase();

    if (actionFilter === "deleted") {
      return message.includes("deleted");
    }

    if (actionFilter === "approved") {
      return message.includes("approved");
    }

    if (actionFilter === "changes") {
      return message.includes("requested changes") ||
        message.includes("changes requested");
    }

    if (actionFilter === "status") {
      return message.includes("status changed");
    }

    if (actionFilter === "created") {
      return message.includes("work added");
    }

    return true;
  });

  // Latest first
  events.sort((a, b) =>
    new Date(b.at).getTime() - new Date(a.at).getTime()
  );

  $("timelineList").innerHTML = events.length
    ? events.map(item => `
      <div class="timeline-item history-event">
        <div class="history-event-heading">
          <label class="history-checkbox-label">
            <input
              type="checkbox"
              class="history-event-checkbox"
              data-key="${escapeHTML(item.selectionKey)}"
              ${historySelection.has(item.selectionKey) ? "checked" : ""}
            >
            <span>Select</span>
          </label>

          <strong>${escapeHTML(item.message || "Activity")}</strong>
        </div>

        <p>📌 ${escapeHTML(item.title || "Untitled task")}</p>
        <p>👤 ${escapeHTML(item.userName || "Unknown")} (${escapeHTML(item.userId || "")})</p>
        <p>✍️ Action by: ${escapeHTML(item.by || "Unknown")}</p>
        <p>🕒 ${formatTime(item.at)}</p>
      </div>
    `).join("")
    : renderEmpty("No activities found for this filter.");

  updateHistorySelectionUI();
}

// HISTORY CHECKBOX EVENTS
document.addEventListener("change", event => {
  if (!currentUser || currentUser.role !== "manager") return;

  if (event.target.classList.contains("history-event-checkbox")) {
    const key = event.target.dataset.key;

    if (event.target.checked) {
      historySelection.add(key);
    } else {
      historySelection.delete(key);
    }

    updateHistorySelectionUI();
  }

  if (event.target.id === "historySelectAll") {
    const checkboxes = document.querySelectorAll(".history-event-checkbox");

    checkboxes.forEach(checkbox => {
      checkbox.checked = event.target.checked;

      const key = checkbox.dataset.key;

      if (event.target.checked) {
        historySelection.add(key);
      } else {
        historySelection.delete(key);
      }
    });

    updateHistorySelectionUI();
  }
});

// DELETE SELECTED HISTORY
function deleteSelectedHistory() {
  if (!currentUser || currentUser.role !== "manager") return;

  if (historySelection.size === 0) {
    showToast("Please select history events first.");
    return;
  }

  const count = historySelection.size;

  if (!confirm(`Delete ${count} selected history event(s)? This cannot be undone.`)) {
    return;
  }

  const activeSelections = new Map();
  const deletedSelections = new Set();

  historySelection.forEach(key => {
    const parts = key.split("|");

    if (parts[0] === "active" && parts.length === 3) {
      const taskId = parts[1];
      const eventId = parts[2];

      if (!activeSelections.has(taskId)) {
        activeSelections.set(taskId, new Set());
      }

      activeSelections.get(taskId).add(eventId);
    }

    if (parts[0] === "deleted" && parts.length === 2) {
      deletedSelections.add(parts[1]);
    }
  });

  // Remove selected events from active tasks.
  tasks.forEach(task => {
    const selectedIds = activeSelections.get(task.id);

    if (selectedIds && Array.isArray(task.timeline)) {
      task.timeline = task.timeline.filter(event =>
        !selectedIds.has(event.id)
      );
    }
  });

  // Remove selected events from deleted task history.
  deletedHistory = deletedHistory.filter(event =>
    !deletedSelections.has(event.id)
  );

  saveTasks();
  saveDeletedHistory();

  historySelection.clear();

  showToast(`${count} history event(s) deleted.`);

  renderTimeline();
}

document.addEventListener("click", event => {
  if (event.target.id === "deleteSelectedHistory") {
    deleteSelectedHistory();
  }
});

$("historyFilter").addEventListener("change", () => {
  historySelection.clear();
  renderTimeline();
});

$("historyActionFilter").addEventListener("change", () => {
  historySelection.clear();
  renderTimeline();
});

// SESSION RESTORE
migrateHistoryIds();

const savedSession = sessionStorage.getItem(SESSION_KEY);

if (savedSession && USERS[savedSession]) {
  currentUser = { id: savedSession, ...USERS[savedSession] };
  openApp();
} else {
  $("loginPage").classList.remove("hidden");
  $("appPage").classList.add("hidden");
}

// CROSS-TAB STORAGE REFRESH
window.addEventListener("storage", event => {
  if (
    event.key === STORAGE_KEY ||
    event.key === DELETED_HISTORY_KEY
  ) {
    tasks = loadTasks();
    deletedHistory = loadDeletedHistory();

    migrateHistoryIds();

    if (!currentUser) return;

    const activePage =
      document.querySelector(".page:not(.hidden)")?.id;

    if (activePage === "managerDashboard") renderManagerDashboard();
    if (activePage === "userDashboard") renderUserDashboard();
    if (activePage === "plannerPage") renderPlanner();

    if (activePage === "historyPage") {
      historySelection.clear();
      renderTimeline();
    }
  }
});
