
const USERS = {
  MGR001: { password: "1234", name: "Manager", role: "manager" },
  EMP001: { password: "1234", name: "Employee 1", role: "user" },
  EMP002: { password: "1234", name: "Employee 2", role: "user" }
};

const STORAGE_KEY = "workIntelligenceTasks";
const SESSION_KEY = "workIntelligenceSession";

let tasks = loadTasks();
let currentUser = null;
let toastTimer;

const $ = (id) => document.getElementById(id);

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
  return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 10);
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
  return new Date(date).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function makeId() {
  return "task_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
}

// DUPLICATE TASK DETECTION
function normalizeTaskTitle(title) {
  return String(title || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function isDuplicateTask(userId, title, plannedDate) {
  const normalizedTitle = normalizeTaskTitle(title);

  return tasks.some(task =>
    task.userId === userId &&
    normalizeTaskTitle(task.title) === normalizedTitle &&
    task.plannedDate === plannedDate
  );
}

function addTimeline(task, message) {
  if (!Array.isArray(task.timeline)) {
    task.timeline = [];
  }

  task.timeline.unshift({
    message,
    by: currentUser.name,
    at: new Date().toISOString()
  });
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
  } else {
    if (task.status === "completed") {
      actions += `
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

    actions += `
      <button class="action-btn danger"
        data-action="delete-manager"
        data-id="${escapeHTML(task.id)}">
        Delete
      </button>`;
  }

  const blocker = task.blocker
    ? `<div class="warning-box">
        <strong>Blocker:</strong> ${escapeHTML(task.blocker)}
      </div>`
    : "";

  const feedback = task.feedback
    ? `<div class="feedback-box">
        <strong>Manager feedback:</strong> ${escapeHTML(task.feedback)}
      </div>`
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
        ? `<div class="feedback-box">
            <strong>Actual work:</strong> ${escapeHTML(task.actualWork)}
          </div>`
        : ""}

      ${blocker}
      ${feedback}

      ${delayed
        ? `<div class="warning-box">
            ⚠️ Deadline crossed. This work is delayed.
          </div>`
        : ""}

      ${task.status === "completed" && task.reviewStatus === "approved"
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

$("loginForm").addEventListener("submit", (event) => {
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

  $("plannerNav").classList.toggle(
    "hidden",
    currentUser.role === "manager"
  );

  $("historyFilter").classList.toggle(
    "hidden",
    currentUser.role !== "manager"
  );

  showPage("dashboard");
}

$("logoutBtn").addEventListener("click", () => {
  sessionStorage.removeItem(SESSION_KEY);
  currentUser = null;

  $("appPage").classList.add("hidden");
  $("loginPage").classList.remove("hidden");
  $("loginForm").reset();

  showToast("Logged out successfully");
});

// NAVIGATION
function showPage(page) {
  if (!currentUser) return;

  if (page === "planner" && currentUser.role !== "user") {
    showPage("dashboard");
    return;
  }

  const pages = {
    dashboard: currentUser.role === "manager"
      ? "managerDashboard"
      : "userDashboard",
    planner: "plannerPage",
    history: "historyPage"
  };

  document.querySelectorAll(".page").forEach(el => {
    el.classList.add("hidden");
  });

  $(pages[page]).classList.remove("hidden");

  document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.page === page);
  });

  const titles = {
    dashboard: "Dashboard",
    planner: "Daily Work Planner",
    history: "Work Timeline"
  };

  $("pageTitle").textContent = titles[page];

  if (page === "dashboard") {
    currentUser.role === "manager"
      ? renderManagerDashboard()
      : renderUserDashboard();
  }

  if (page === "planner") renderPlanner();
  if (page === "history") renderTimeline();
}

document.querySelectorAll(".nav-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    showPage(btn.dataset.page);
  });
});

document.querySelectorAll("[data-goto]").forEach(btn => {
  btn.addEventListener("click", () => {
    showPage(btn.dataset.goto);
  });
});

// ADD DAILY PLAN + DUPLICATE CHECK
$("planForm").addEventListener("submit", (event) => {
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

  // CHECK DUPLICATE TASK
  if (isDuplicateTask(currentUser.id, title, plannedDate)) {
    showToast("⚠️ Duplicate task! This work is already in today's plan.");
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

  task.timeline = [{
    message: "Work added to daily plan",
    by: currentUser.name,
    at: new Date().toISOString()
  }];

  tasks.unshift(task);
  saveTasks();

  $("planForm").reset();

  showToast("Work added to today's plan.");
  renderPlanner();
  renderUserDashboard();
});

// USER DASHBOARD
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

// UPDATE PROGRESS MODAL
function openUpdateModal(taskId) {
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

$("closeModal").addEventListener("click", () => {
  $("updateModal").classList.add("hidden");
});

$("updateStatus").addEventListener("change", () => {
  const status = $("updateStatus").value;

  if (status === "completed") {
    $("blockerReason").value = "";
  }
});

$("updateForm").addEventListener("submit", (event) => {
  event.preventDefault();

  if (!currentUser || currentUser.role !== "user") return;

  const task = tasks.find(t =>
    t.id === $("updateTaskId").value &&
    t.userId === currentUser.id
  );

  if (!task) return;

  const newStatus = $("updateStatus").value;
  const actual = $("actualWork").value.trim();
  const blocker = $("blockerReason").value;
  const notes = $("updateNotes").value.trim();

  if (newStatus === "blocked" && !blocker) {
    showToast("Please select a blocker reason.");
    return;
  }

  if (newStatus === "pending" && !blocker) {
    showToast("Please select a reason for pending work.");
    return;
  }

  task.status = newStatus;
  task.actualWork = actual;
  task.blocker = newStatus === "completed" ? "" : blocker;
  task.notes = notes;
  task.updatedAt = new Date().toISOString();
  task.reviewStatus = "";

  addTimeline(task, `Work status updated to ${statusLabel(newStatus)}`);

  if (blocker) {
    addTimeline(task, `Blocker reported: ${blocker}`);
  }

  if (actual) {
    addTimeline(task, "Actual work details submitted");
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

// MANAGER APPROVAL / FEEDBACK
function approveTask(taskId) {
  const task = tasks.find(t => t.id === taskId);

  if (
    !task ||
    !currentUser ||
    currentUser.role !== "manager" ||
    task.status !== "completed"
  ) return;

  task.reviewStatus = "approved";
  task.feedback = "";
  task.updatedAt = new Date().toISOString();

  addTimeline(task, "Work approved by manager");

  saveTasks();

  showToast("Work approved.");
  renderManagerDashboard();
}

function openFeedbackModal(taskId) {
  const task = tasks.find(t => t.id === taskId);

  if (!task || currentUser.role !== "manager") return;

  $("feedbackTaskId").value = task.id;
  $("feedbackText").value = "";

  $("feedbackModal").classList.remove("hidden");
}

$("closeFeedback").addEventListener("click", () => {
  $("feedbackModal").classList.add("hidden");
});

$("feedbackForm").addEventListener("submit", (event) => {
  event.preventDefault();

  const task = tasks.find(t =>
    t.id === $("feedbackTaskId").value
  );

  if (!task || !currentUser || currentUser.role !== "manager") {
    return;
  }

  const feedback = $("feedbackText").value.trim();

  if (!feedback) return;

  task.feedback = feedback;
  task.reviewStatus = "changes";
  task.updatedAt = new Date().toISOString();

  addTimeline(task, `Manager requested changes: ${feedback}`);

  saveTasks();

  $("feedbackModal").classList.add("hidden");

  showToast("Feedback sent to employee.");
  renderManagerDashboard();
});

// DELETE
function deleteTask(taskId, managerDelete = false) {
  const task = tasks.find(t => t.id === taskId);

  if (!task || !currentUser) return;

  const allowed = managerDelete
    ? currentUser.role === "manager"
    : currentUser.role === "user" && task.userId === currentUser.id;

  if (!allowed) return;

  if (!confirm("Are you sure you want to delete this work?")) {
    return;
  }

  tasks = tasks.filter(t => t.id !== taskId);

  saveTasks();

  showToast("Work deleted.");

  if (currentUser.role === "manager") {
    renderManagerDashboard();
  } else {
    renderPlanner();
    renderUserDashboard();
  }
}

// ACTION BUTTON HANDLING
document.addEventListener("click", (event) => {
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

  if (action === "delete-user") {
    deleteTask(id, false);
  }

  if (action === "delete-manager") {
    deleteTask(id, true);
  }
});

// TIMELINE
function renderTimeline() {
  if (!currentUser) return;

  let visibleTasks = currentUser.role === "manager"
    ? tasks
    : myTasks();

  if (currentUser.role === "manager") {
    const filter = $("historyFilter").value;

    if (filter !== "all") {
      visibleTasks = visibleTasks.filter(t => t.userId === filter);
    }
  }

  const events = [];

  visibleTasks.forEach(task => {
    (task.timeline || []).forEach(item => {
      events.push({
        ...item,
        title: task.title,
        userName: task.userName,
        userId: task.userId
      });
    });
  });

  events.sort((a, b) =>
    new Date(b.at) - new Date(a.at)
  );

  $("timelineList").innerHTML = events.length
    ? events.map(item => `
      <div class="timeline-item">
        <strong>${escapeHTML(item.message)}</strong>
        <p>📌 ${escapeHTML(item.title)}</p>
        <p>👤 ${escapeHTML(item.userName)} (${escapeHTML(item.userId)}) · ${escapeHTML(item.by)}</p>
        <p>🕒 ${formatTime(item.at)}</p>
      </div>
    `).join("")
    : renderEmpty("No work activity has been recorded yet.");
}

$("historyFilter").addEventListener("change", renderTimeline);

// INITIAL SESSION RESTORE
const savedSession = sessionStorage.getItem(SESSION_KEY);

if (savedSession && USERS[savedSession]) {
  currentUser = {
    id: savedSession,
    ...USERS[savedSession]
  };

  openApp();
} else {
  $("loginPage").classList.remove("hidden");
  $("appPage").classList.add("hidden");
}

// KEEP DATA FRESH WHEN STORAGE CHANGES IN ANOTHER TAB
window.addEventListener("storage", (event) => {
  if (event.key === STORAGE_KEY) {
    tasks = loadTasks();

    if (!currentUser) return;

    const activePage =
      document.querySelector(".page:not(.hidden)")?.id;

    if (activePage === "managerDashboard") {
      renderManagerDashboard();
    }

    if (activePage === "userDashboard") {
      renderUserDashboard();
    }

    if (activePage === "plannerPage") {
      renderPlanner();
    }

    if (activePage === "historyPage") {
      renderTimeline();
    }
  }
});
