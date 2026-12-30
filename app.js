const form = document.querySelector("#profile-form");
const candidateGrid = document.querySelector("#candidate-grid");
const statusMessage = document.querySelector("#live-status");
const errorMessage = document.querySelector("#form-error");
const refreshButton = form.querySelector('button[type="submit"]');
const dialog = document.querySelector("#match-dialog");
const dialogContent = document.querySelector("#dialog-content");
const dialogClose = document.querySelector("#dialog-close");
const discoverView = document.querySelector("#discover-view");
const buddiesView = document.querySelector("#buddies-view");
const buddyList = document.querySelector("#buddy-list");
const chatEmpty = document.querySelector("#chat-empty");
const chatContent = document.querySelector("#chat-content");
const chatHeader = document.querySelector("#chat-header");
const chatMessages = document.querySelector("#chat-messages");
const upcomingSessions = document.querySelector("#upcoming-sessions");
const chatForm = document.querySelector("#chat-form");
const scheduleForm = document.querySelector("#schedule-form");
const schedulePanel = document.querySelector("#schedule-panel");
const scheduleToggle = document.querySelector("#schedule-toggle");
const scheduleError = document.querySelector("#schedule-error");
const navLinks = document.querySelectorAll(".nav-link[data-view]");
const toast = document.querySelector("#toast");
const requestDelayMs = 2600;
const requestStates = readSessionState("studybuddy.requests", {});
const messagesByBuddy = readSessionState("studybuddy.messages", {});
const sessionsByBuddy = readSessionState("studybuddy.sessions", {});

let currentRecommendations = [];
let selectedBuddyId = null;
let toastTimeout;

function readSessionState(key, fallback) {
  const saved = sessionStorage.getItem(key);
  return saved ? JSON.parse(saved) : fallback;
}

function saveSessionState(key, value) {
  sessionStorage.setItem(key, JSON.stringify(value));
}

function showToast(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    toast.hidden = true;
  }, 3200);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);
}

function getProfile() {
  const formData = new FormData(form);
  const courses = String(formData.get("courses"))
    .split(",")
    .map((course) => course.trim())
    .filter(Boolean);
  return {
    courses,
    free_hours: Number(formData.get("free_hours")),
    weekly_study_hours: Number(formData.get("weekly_study_hours")),
    study_style: formData.get("study_style"),
    meeting_format: formData.get("meeting_format"),
    language: formData.get("language"),
    location_distance_km: Number(formData.get("location_distance_km")),
    segment: formData.get("segment"),
  };
}

function initials(name) {
  return name
    .replace(/\.$/, "")
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function renderCard(person, index) {
  const courses = person.courses.slice(0, 3)
    .map((course) => `<span class="course-chip">${escapeHtml(course)}</span>`)
    .join("");
  const extraCourse = person.courses.length > 3
    ? `<span class="course-chip">+${person.courses.length - 3}</span>`
    : "";
  const topClass = index === 0 ? " top-match" : "";
  const matchCourses = person.match_facts.shared_courses;
  const distance = person.match_facts.distance_km;
  const request = requestStates[person.id];
  const requestStatus = request?.status || "idle";
  const requestLabel = requestStatus === "pending"
    ? "Request sent"
    : requestStatus === "accepted"
      ? "Accepted · Open chat"
      : "Send study request";
  const requestClass = requestStatus === "pending" ? " pending" : requestStatus === "accepted" ? " accepted" : "";
  return `
    <article class="candidate-card${topClass}">
      <div class="card-top">
        <div class="candidate-avatar avatar-${index % 5}" aria-hidden="true">${escapeHtml(initials(person.name))}</div>
        <div class="candidate-heading">
          <h3>${escapeHtml(person.name)}</h3>
          <span class="segment-label">${escapeHtml(person.segment)}</span>
        </div>
        <div class="probability" aria-label="${person.probability_percent}% estimated match probability">
          <strong>${person.probability_percent}%</strong>
          <span>match fit</span>
        </div>
      </div>
      <p class="card-bio">${escapeHtml(person.bio)}</p>
      <div class="course-list">${courses}${extraCourse}</div>
      <div class="card-bottom">
        <div class="card-facts">
          <span class="card-fact"><span aria-hidden="true">✳</span>${matchCourses} shared</span>
          <span class="card-fact"><span aria-hidden="true">⌖</span>${distance.toFixed(1)} km</span>
        </div>
        <button class="detail-button" type="button" data-profile-id="${escapeHtml(person.id)}">Match details&nbsp; →</button>
      </div>
      <div class="request-area">
        <button class="request-button${requestClass}" type="button" data-request-id="${escapeHtml(person.id)}" ${requestStatus === "pending" ? "disabled" : ""}>${requestLabel}</button>
      </div>
    </article>`;
}

function renderRecommendations(recommendations) {
  if (!recommendations.length) {
    candidateGrid.innerHTML = '<div class="empty-state">No sample students are available right now.</div>';
    return;
  }
  const sorted = [...recommendations].sort((a, b) => b.probability - a.probability);
  currentRecommendations = sorted;
  candidateGrid.innerHTML = sorted.map(renderCard).join("");
  document.querySelector("#match-count").textContent = String(sorted.length);
  updateBuddyCounts();
  candidateGrid.querySelectorAll(".detail-button").forEach((button) => {
    button.addEventListener("click", () => {
      const selected = sorted.find((person) => person.id === button.dataset.profileId);
      if (selected) openDetails(selected);
    });
  });
  candidateGrid.querySelectorAll(".request-button").forEach((button) => {
    button.addEventListener("click", () => handleStudyRequest(button.dataset.requestId));
  });
  renderBuddyList();
}

function acceptedBuddies() {
  return currentRecommendations.filter((person) => requestStates[person.id]?.status === "accepted");
}

function updateBuddyCounts() {
  const count = Object.values(requestStates).filter((request) => request.status === "accepted").length;
  document.querySelector("#buddy-count").textContent = String(count);
  document.querySelector("#buddy-count").hidden = count === 0;
  document.querySelector("#accepted-count").textContent = String(count);
  document.querySelector("#buddy-list-count").textContent = String(count);
}

function renderBuddyList() {
  const buddies = acceptedBuddies();
  updateBuddyCounts();
  if (!buddies.length) {
    buddyList.innerHTML = '<div class="buddy-list-empty">Accepted study requests will show up here.</div>';
    return;
  }
  buddyList.innerHTML = buddies.map((person, index) => `
    <button class="buddy-list-item${selectedBuddyId === person.id ? " selected" : ""}" type="button" data-buddy-id="${escapeHtml(person.id)}">
      <span class="candidate-avatar avatar-${index % 5}" aria-hidden="true">${escapeHtml(initials(person.name))}</span>
      <span class="buddy-list-copy"><strong>${escapeHtml(person.name)}</strong><span>${escapeHtml(person.segment)}</span></span>
      <span class="buddy-online" aria-label="Connected"></span>
    </button>`).join("");
  buddyList.querySelectorAll(".buddy-list-item").forEach((button) => {
    button.addEventListener("click", () => selectBuddy(button.dataset.buddyId));
  });
}

function setView(view) {
  const destination = view === "buddies" ? "buddies" : "discover";
  discoverView.hidden = destination === "buddies";
  buddiesView.hidden = destination !== "buddies";
  navLinks.forEach((link) => {
    const activeView = link.dataset.view === "profile" ? "discover" : link.dataset.view;
    link.classList.toggle("active", activeView === destination);
  });
  if (destination === "buddies") {
    renderBuddyList();
    const buddies = acceptedBuddies();
    const buddyId = buddies.some((person) => person.id === selectedBuddyId)
      ? selectedBuddyId
      : buddies[0]?.id;
    if (buddyId) selectBuddy(buddyId);
    else {
      chatEmpty.hidden = false;
      chatContent.hidden = true;
    }
  }
  if (view === "profile") {
    document.querySelector("#my-profile").scrollIntoView({ behavior: "smooth", block: "start" });
  } else {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

function addChatMessage(buddyId, from, text) {
  const messages = messagesByBuddy[buddyId] || [];
  messages.push({ from, text, timestamp: Date.now() });
  messagesByBuddy[buddyId] = messages;
  try {
    saveSessionState("studybuddy.messages", messagesByBuddy);
  } catch (error) {
    messages.pop();
    showToast("This browser session could not save the message. Please try again.");
    return false;
  }
  if (selectedBuddyId === buddyId) renderChatMessages();
  return true;
}

function renderChatMessages() {
  if (!selectedBuddyId) return;
  const messages = messagesByBuddy[selectedBuddyId] || [];
  chatMessages.replaceChildren();
  messages.forEach((message) => {
    const row = document.createElement("div");
    row.className = `chat-row${message.from === "me" ? " mine" : ""}`;
    const bubble = document.createElement("div");
    bubble.className = "chat-bubble";
    bubble.textContent = message.text;
    const time = document.createElement("span");
    time.className = "chat-time";
    time.textContent = new Date(message.timestamp).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
    row.append(bubble, time);
    chatMessages.append(row);
  });
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function renderUpcomingSessions() {
  if (!selectedBuddyId) return;
  const sessions = (sessionsByBuddy[selectedBuddyId] || [])
    .map((session) => ({ ...session, startsAt: new Date(`${session.day}T${session.time}`) }))
    .filter((session) => session.startsAt.getTime() >= Date.now())
    .sort((a, b) => a.startsAt - b.startsAt);
  upcomingSessions.innerHTML = sessions.map((session) => `
    <article class="session-card">
      <span class="session-calendar" aria-hidden="true">▦</span>
      <span class="session-info">
        <strong>Study session · ${escapeHtml(session.startsAt.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }))} · ${escapeHtml(session.startsAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }))}</strong>
        <span>${escapeHtml(session.place)}</span>
      </span>
      <span class="session-upcoming">Upcoming</span>
    </article>`).join("");
}

function selectBuddy(buddyId) {
  const buddy = acceptedBuddies().find((person) => person.id === buddyId);
  if (!buddy) return;
  selectedBuddyId = buddyId;
  chatEmpty.hidden = true;
  chatContent.hidden = false;
  chatHeader.innerHTML = `
    <span class="candidate-avatar avatar-${(buddy.id.length + buddy.name.length) % 5}" aria-hidden="true">${escapeHtml(initials(buddy.name))}</span>
    <span class="chat-header-copy"><strong>${escapeHtml(buddy.name)}</strong><span>${escapeHtml(buddy.segment)} · connected study buddy</span></span>
    <span class="buddy-online" aria-label="Connected"></span>`;
  schedulePanel.hidden = true;
  scheduleToggle.innerHTML = '<span aria-hidden="true">▦</span> Schedule a study session';
  renderBuddyList();
  renderUpcomingSessions();
  renderChatMessages();
}

function handleStudyRequest(buddyId) {
  const existing = requestStates[buddyId];
  if (existing?.status === "accepted") {
    setView("buddies");
    selectBuddy(buddyId);
    return;
  }
  if (existing?.status === "pending") return;
  requestStates[buddyId] = { status: "pending", requestedAt: Date.now() };
  try {
    saveSessionState("studybuddy.requests", requestStates);
  } catch (error) {
    delete requestStates[buddyId];
    showToast("This browser session could not save your request. Please try again.");
    return;
  }
  renderRecommendations(currentRecommendations);
  const buddy = currentRecommendations.find((person) => person.id === buddyId);
  if (buddy) showToast(`Study request sent to ${buddy.name}.`);
  setTimeout(() => acceptStudyRequest(buddyId), requestDelayMs);
}

function acceptStudyRequest(buddyId) {
  const request = requestStates[buddyId];
  if (!request || request.status !== "pending") return;
  requestStates[buddyId] = { ...request, status: "accepted", acceptedAt: Date.now() };
  try {
    saveSessionState("studybuddy.requests", requestStates);
  } catch (error) {
    requestStates[buddyId] = request;
    showToast("This browser session could not save the accepted request.");
    return;
  }
  if (!messagesByBuddy[buddyId]?.length) {
    messagesByBuddy[buddyId] = [{
      from: "buddy",
      text: "Hey! So happy to study together. When are you free?",
      timestamp: Date.now(),
    }];
    try {
      saveSessionState("studybuddy.messages", messagesByBuddy);
    } catch (error) {
      showToast("The buddy connected, but the welcome message could not be saved.");
    }
  }
  renderRecommendations(currentRecommendations);
  renderBuddyList();
  const buddy = currentRecommendations.find((person) => person.id === buddyId);
  if (buddiesView.hidden === false && !selectedBuddyId) selectBuddy(buddyId);
  if (buddy) showToast(`${buddy.name} accepted — you can now chat in My buddies.`);
}

function restorePendingRequests() {
  Object.entries(requestStates).forEach(([buddyId, request]) => {
    if (request.status !== "pending") return;
    const elapsed = Date.now() - Number(request.requestedAt || Date.now());
    setTimeout(() => acceptStudyRequest(buddyId), Math.max(0, requestDelayMs - elapsed));
  });
}

function setDefaultSessionDay() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const localDate = [
    tomorrow.getFullYear(),
    String(tomorrow.getMonth() + 1).padStart(2, "0"),
    String(tomorrow.getDate()).padStart(2, "0"),
  ].join("-");
  document.querySelector("#session-day").min = localDateInput(new Date());
  document.querySelector("#session-day").value = localDate;
}

function localDateInput(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function sendChatMessage(event) {
  event.preventDefault();
  if (!selectedBuddyId) return;
  const input = chatForm.elements.namedItem("message");
  const text = input.value.trim();
  if (!text) return;
  if (!addChatMessage(selectedBuddyId, "me", text)) return;
  input.value = "";
  const buddyId = selectedBuddyId;
  const replies = [
    "That sounds good! Let’s make it happen.",
    "Perfect, I’ll bring my notes. 😊",
    "Nice! Looking forward to a productive session.",
  ];
  const reply = replies[Math.floor(Math.random() * replies.length)];
  setTimeout(() => {
    if (requestStates[buddyId]?.status === "accepted") addChatMessage(buddyId, "buddy", reply);
  }, 1300);
}

function scheduleStudySession(event) {
  event.preventDefault();
  scheduleError.hidden = true;
  if (!selectedBuddyId) return;
  const formData = new FormData(scheduleForm);
  const day = String(formData.get("day") || "");
  const time = String(formData.get("time") || "");
  const place = String(formData.get("place") || "").trim();
  const startsAt = new Date(`${day}T${time}`);
  if (!day || !time || !place || !Number.isFinite(startsAt.getTime()) || startsAt.getTime() <= Date.now()) {
    scheduleError.textContent = "Choose a future day and time, and add a place to meet.";
    scheduleError.hidden = false;
    return;
  }
  const sessions = sessionsByBuddy[selectedBuddyId] || [];
  sessions.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    day,
    time,
    place,
  });
  sessionsByBuddy[selectedBuddyId] = sessions;
  try {
    saveSessionState("studybuddy.sessions", sessionsByBuddy);
  } catch (error) {
    sessions.pop();
    showToast("This browser session could not save your study session.");
    return;
  }
  renderUpcomingSessions();
  scheduleForm.reset();
  setDefaultSessionDay();
  schedulePanel.hidden = true;
  scheduleToggle.innerHTML = '<span aria-hidden="true">▦</span> Schedule a study session';
  showToast("Study session added to your chat.");
}

function openDetails(person) {
  const score = person.probability_percent;
  const path = person.decision_path
    .map((step) => `<li>${escapeHtml(step)}</li>`)
    .join("");
  const facts = [
    ["Shared courses", `${person.match_facts.shared_courses}`],
    ["Estimated free-time overlap", `${person.match_facts.estimated_overlap_hours.toFixed(1)} hrs / week`],
    ["Estimated distance", `${person.match_facts.distance_km.toFixed(1)} km`],
    ["Study style", person.match_facts.study_style_match ? "Compatible" : "Different rhythms"],
    ["Meeting format", person.match_facts.meeting_format_match ? "Compatible" : "Different preferences"],
    ["Study language", person.match_facts.study_language_match ? "Compatible" : "Different preferences"],
  ];
  dialogContent.innerHTML = `
    <div class="dialog-inner">
      <div class="dialog-person">
        <div class="candidate-avatar avatar-${(person.id.length + person.name.length) % 5}" aria-hidden="true">${escapeHtml(initials(person.name))}</div>
        <div>
          <h2 id="dialog-title">${escapeHtml(person.name)}</h2>
          <p>${escapeHtml(person.segment)} · ${escapeHtml(person.study_style)}</p>
        </div>
      </div>
      <div class="dialog-score">
        <div class="score-ring"><span>${score}%</span></div>
        <div><strong>Estimated successful-match probability</strong><small>Based on the trained StudyBuddy decision tree and the profile details you entered.</small></div>
      </div>
      <h3 class="dialog-section-title"><span aria-hidden="true">✳</span> Why this match?</h3>
      <div class="match-facts">${facts.map(([label, value]) => `
        <div class="match-fact"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join("")}
      </div>
      <h3 class="dialog-section-title"><span aria-hidden="true">⌁</span> The model's decision path</h3>
      <ol class="path-list">${path}</ol>
      <p class="path-note">These are the rules the tree followed for this pair, translated into plain language. The estimate is a demo—not a promise of future behavior.</p>
    </div>`;
  dialog.showModal();
}

async function updateMatches(event) {
  if (event) event.preventDefault();
  errorMessage.hidden = true;
  errorMessage.textContent = "";
  refreshButton.disabled = true;
  statusMessage.innerHTML = '<span class="online-dot"></span> Updating your matches…';
  try {
    const response = await fetch("/api/recommendations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(getProfile()),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not update recommendations.");
    renderRecommendations(result.recommendations);
    statusMessage.innerHTML = '<span class="online-dot"></span> Sorted by match fit';
  } catch (error) {
    statusMessage.textContent = "Could not refresh";
    errorMessage.textContent = error.message || "Something went wrong. Please try again.";
    errorMessage.hidden = false;
  } finally {
    refreshButton.disabled = false;
  }
}

form.addEventListener("submit", updateMatches);
navLinks.forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    setView(link.dataset.view);
  });
});
document.querySelector("#chat-empty [data-view]").addEventListener("click", () => setView("discover"));
chatForm.addEventListener("submit", sendChatMessage);
scheduleForm.addEventListener("submit", scheduleStudySession);
scheduleToggle.addEventListener("click", () => {
  schedulePanel.hidden = !schedulePanel.hidden;
  scheduleError.hidden = true;
  scheduleToggle.innerHTML = schedulePanel.hidden
    ? '<span aria-hidden="true">▦</span> Schedule a study session'
    : '<span aria-hidden="true">▦</span> Hide scheduling';
});
document.querySelector("#schedule-close").addEventListener("click", () => {
  schedulePanel.hidden = true;
  scheduleToggle.innerHTML = '<span aria-hidden="true">▦</span> Schedule a study session';
});
dialogClose.addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) dialog.close();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && dialog.open) dialog.close();
});

setDefaultSessionDay();
restorePendingRequests();
updateMatches();
