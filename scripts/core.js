const STORAGE_KEY_PREFIX = "teachio-app-state-v1";
const USERS_KEY = "teachio-local-users-v1";
const SESSION_KEY = "teachio-active-session-v1";
const DEFAULT_EMOJI = "📘";
const DEFAULT_GROQ_MODEL = "llama-3.3-70b-versatile";
const GROQ_API_KEY = "API_KEY";
const PDF_WORKER_URL = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

// Predefined interest tags
const PREDEFINED_INTERESTS = [
    "Mathematics",
    "Science",
    "History",
    "Literature",
    "Languages",
    "Arts",
    "Physical Education",
    "Geography",
    "Technology",
    "Economics",
    "Philosophy",
    "Music",
    "Biology",
    "Chemistry",
    "Physics",
    "Computer Science"
];
let currentUser = loadCurrentUser();
let appState = createEmptyAppState();

let activeUnitRef = null;
let activeStudyUnitId = null;
let podcastAudioScript = "";
let podcastUtterance = null;
let libraryInitialized = false;
let mindMapState = {
    data: null,
    focusBranchId: "all",
    expandedBranchIds: []
};
let quizState = {
    questions: [],
    currentIdx: 0,
    answers: [],
    subjectId: "",
    subject: "",
    unitId: "",
    unit: "",
    sourceLabel: "",
    focusConcepts: [],
    isFinalEvaluation: false
};
let teachBackState = {
    subjectId: "",
    unitId: "",
    plan: null,
    currentTopicIdx: 0,
    stage: "explanation",
    currentPrompt: "",
    topicHistories: []
};

function createEmptyAppState() {
    return {
        subjects: [],
        lastOpenedUnitId: null,
        studyActiveUnitId: null,
        activityLog: [],
        quizAttempts: [],
        studyMinutes: 0
    };
}

function getUserStorageKey(userId) {
    return `${STORAGE_KEY_PREFIX}:${userId}`;
}

function loadUsers() {
    try {
        const saved = localStorage.getItem(USERS_KEY);
        return saved ? JSON.parse(saved) : [];
    } catch (error) {
        console.error("Failed to load users", error);
        return [];
    }
}

function saveUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

function loadCurrentUser() {
    try {
        const saved = localStorage.getItem(SESSION_KEY);
        return saved ? JSON.parse(saved) : null;
    } catch (error) {
        console.error("Failed to load active session", error);
        return null;
    }
}

function saveCurrentUser(user) {
    currentUser = user;
    if (user) {
        localStorage.setItem(SESSION_KEY, JSON.stringify({
            id: user.id,
            name: user.name,
            email: user.email,
            meta: user.meta || "",
            school: user.school || "",
            interests: user.interests || []
        }));
    } else {
        localStorage.removeItem(SESSION_KEY);
    }
}

function loadAppState() {
    if (!currentUser || !currentUser.id) {
        return createEmptyAppState();
    }

    try {
        const saved = localStorage.getItem(getUserStorageKey(currentUser.id));
        if (!saved) {
            return createEmptyAppState();
        }

        const parsed = JSON.parse(saved);
        return {
            subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
            lastOpenedUnitId: parsed.lastOpenedUnitId || null,
            studyActiveUnitId: parsed.studyActiveUnitId || null,
            activityLog: Array.isArray(parsed.activityLog) ? parsed.activityLog : [],
            quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [],
            studyMinutes: Number.isFinite(parsed.studyMinutes) ? parsed.studyMinutes : 0
        };
    } catch (error) {
        console.error("Failed to load app state", error);
        return createEmptyAppState();
    }
}

function saveAppState() {
    if (!currentUser || !currentUser.id) return;
    localStorage.setItem(getUserStorageKey(currentUser.id), JSON.stringify(appState));
}

function setAppState(nextState) {
    appState = {
        subjects: Array.isArray(nextState.subjects) ? nextState.subjects : [],
        lastOpenedUnitId: nextState.lastOpenedUnitId || null,
        studyActiveUnitId: nextState.studyActiveUnitId || null,
        activityLog: Array.isArray(nextState.activityLog) ? nextState.activityLog : [],
        quizAttempts: Array.isArray(nextState.quizAttempts) ? nextState.quizAttempts : [],
        studyMinutes: Number.isFinite(nextState.studyMinutes) ? nextState.studyMinutes : 0
    };
}

function createId(prefix) {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function hashPassword(value) {
    return btoa(unescape(encodeURIComponent(value)));
}

function normalizeEmail(value) {
    return String(value || "").trim().toLowerCase();
}

function showAuthMessage(message, isError = true) {
    const el = document.getElementById("authMessage");
    if (!el) return;
    el.style.display = message ? "block" : "none";
    el.textContent = message;
    el.style.borderLeftColor = isError ? "#d97d6e" : "var(--accent)";
}

function showAuthTab(tab) {
    const loginForm = document.getElementById("loginForm");
    const signupForm = document.getElementById("signupForm");
    const loginTabBtn = document.getElementById("loginTabBtn");
    const signupTabBtn = document.getElementById("signupTabBtn");
    if (!loginForm || !signupForm || !loginTabBtn || !signupTabBtn) return;

    const isLogin = tab === "login";
    loginForm.style.display = isLogin ? "block" : "none";
    signupForm.style.display = isLogin ? "none" : "block";
    loginTabBtn.classList.toggle("active", isLogin);
    signupTabBtn.classList.toggle("active", !isLogin);
    showAuthMessage("");
}

function getDisplayMeta(user) {
    const parts = [user.meta, user.school].map((value) => String(value || "").trim()).filter(Boolean);
    return parts.length ? parts.join(" • ") : "Local learner profile";
}

function formatRelativeTime(value) {
    const timestamp = new Date(value).getTime();
    if (Number.isNaN(timestamp)) return "just now";

    const diffMs = Date.now() - timestamp;
    const diffMinutes = Math.max(1, Math.floor(diffMs / 60000));
    if (diffMinutes < 60) return `${diffMinutes} minute${diffMinutes === 1 ? "" : "s"} ago`;

    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? "" : "s"} ago`;

    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays} day${diffDays === 1 ? "" : "s"} ago`;

    return new Date(value).toLocaleDateString();
}

function getActivityDays() {
    return [...new Set((appState.activityLog || []).map((entry) => {
        const date = new Date(entry.timestamp);
        if (Number.isNaN(date.getTime())) return null;
        return date.toISOString().slice(0, 10);
    }).filter(Boolean))].sort().reverse();
}

function getCurrentStreak() {
    const days = getActivityDays();
    if (!days.length) return 0;

    let streak = 0;
    const cursor = new Date();
    cursor.setHours(0, 0, 0, 0);

    for (const day of days) {
        const iso = cursor.toISOString().slice(0, 10);
        if (day !== iso) {
            if (streak === 0) {
                cursor.setDate(cursor.getDate() - 1);
                if (day !== cursor.toISOString().slice(0, 10)) break;
            } else {
                break;
            }
        }

        streak += 1;
        cursor.setDate(cursor.getDate() - 1);
    }

    return streak;
}

function formatStudyMinutes(totalMinutes) {
    const minutes = Math.max(0, Math.round(totalMinutes || 0));
    if (minutes >= 60) {
        const hours = minutes / 60;
        return `${hours % 1 === 0 ? hours.toFixed(0) : hours.toFixed(1)}h`;
    }
    return `${minutes}m`;
}

function recordActivity(entry) {
    appState.activityLog.unshift({
        id: createId("activity"),
        timestamp: new Date().toISOString(),
        title: entry.title,
        detail: entry.detail || "",
        badge: entry.badge || "",
        type: entry.type || "general"
    });
    appState.activityLog = appState.activityLog.slice(0, 25);
    saveAppState();
    renderDashboard();
}

function renderDashboard() {
    const subjectCount = appState.subjects.length;
    const quizAttempts = appState.quizAttempts || [];
    const averageScore = quizAttempts.length
        ? Math.round(quizAttempts.reduce((sum, attempt) => sum + (attempt.score || 0), 0) / quizAttempts.length)
        : null;
    const streak = getCurrentStreak();
    const welcomeSubtext = document.getElementById("welcomeSubtext");
    const streakNumber = document.getElementById("streakNumber");
    const statSubjects = document.getElementById("statSubjects");
    const statQuizzes = document.getElementById("statQuizzes");
    const statAverageScore = document.getElementById("statAverageScore");
    const statStudyTime = document.getElementById("statStudyTime");
    const recentActivityList = document.getElementById("recentActivityList");

    if (welcomeSubtext) {
        welcomeSubtext.textContent = subjectCount
            ? `You're tracking ${subjectCount} saved ${subjectCount === 1 ? "subject" : "subjects"} on this device.`
            : "Create a subject and start studying to build your dashboard.";
    }
    if (streakNumber) streakNumber.textContent = String(streak);
    if (statSubjects) statSubjects.textContent = String(subjectCount);
    if (statQuizzes) statQuizzes.textContent = String(quizAttempts.length);
    if (statAverageScore) statAverageScore.textContent = averageScore === null ? "--" : `${averageScore}%`;
    if (statStudyTime) statStudyTime.textContent = formatStudyMinutes(appState.studyMinutes);

    if (recentActivityList) {
        recentActivityList.innerHTML = (appState.activityLog || []).length
            ? appState.activityLog.slice(0, 5).map((entry) => `
                <div class="activity-item">
                    <div class="activity-item-text">
                        <h3>${escapeHtml(entry.title)}</h3>
                        <p>${escapeHtml(entry.detail)} • ${escapeHtml(formatRelativeTime(entry.timestamp))}</p>
                    </div>
                    <div class="activity-badge">${escapeHtml(entry.badge || "Done")}</div>
                </div>
            `).join("")
            : `<div class="activity-item"><div class="activity-item-text"><h3>No activity yet</h3><p>Your recent study actions will show up here.</p></div><div class="activity-badge">New</div></div>`;
    }
}

function updateUserInterface() {
    if (!currentUser) return;

    const shortName = currentUser.name ? currentUser.name.split(" ")[0] : "Student";
    const initial = shortName.charAt(0).toUpperCase() || "S";
    const subjectCount = appState.subjects.length;
    const subjectLabel = subjectCount === 1 ? "subject" : "subjects";
    const welcomeHeading = document.getElementById("welcomeHeading");
    const userName = document.getElementById("userName");
    const sidebarUserName = document.getElementById("sidebarUserName");
    const sidebarUserMeta = document.getElementById("sidebarUserMeta");
    const profileAvatar = document.getElementById("profileAvatar");
    const profileName = document.getElementById("profileName");
    const profileEmail = document.getElementById("profileEmail");
    const profileMeta = document.getElementById("profileMeta");

    if (welcomeHeading) welcomeHeading.textContent = `Welcome, ${shortName}!`;
    if (userName) userName.textContent = shortName;
    if (sidebarUserName) sidebarUserName.textContent = currentUser.name;
    if (sidebarUserMeta) sidebarUserMeta.textContent = getDisplayMeta(currentUser);
    if (profileAvatar) profileAvatar.textContent = initial;
    if (profileName) profileName.textContent = currentUser.name;
    if (profileEmail) profileEmail.textContent = currentUser.email;
    if (profileMeta) profileMeta.textContent = getDisplayMeta(currentUser);
    renderProfileProgress();
    renderProfileInterests();

    renderDashboard();
}

function enterApp(user) {
    saveCurrentUser(user);
    setAppState(loadAppState());
    document.getElementById("authScreen").style.display = "none";
    document.getElementById("appShell").style.display = "flex";
    updateUserInterface();
    initializeLibrary();
    renderStudySubjects();
    renderQuizSubjectOptions();
    renderMindMapSubjectOptions();
    renderTeachBackSubjectOptions();
    renderMnemonicSubjectOptions();
    renderPodcastSubjectOptions();
    renderFlashcardSubjectOptions();
    restoreStudyUnit();
    updateUnits();
    updateMindMapUnits();
    updateTeachBackUnits();
    updateMnemonicUnits();
    updatePodcastUnits();
    updateFlashcardUnits();
}

function signupUser() {
    const name = document.getElementById("signupName")?.value.trim() || "";
    const email = normalizeEmail(document.getElementById("signupEmail")?.value);
    const meta = document.getElementById("signupMeta")?.value.trim() || "";
    const school = document.getElementById("signupSchool")?.value.trim() || "";
    const password = document.getElementById("signupPassword")?.value || "";

    if (!name || !email || !password) {
        showAuthMessage("Name, email, and password are required.");
        return;
    }

    const users = loadUsers();
    if (users.some((user) => user.email === email)) {
        showAuthMessage("An account with that email already exists.");
        return;
    }

    const user = {
        id: createId("user"),
        name,
        email,
        meta,
        school,
        passwordHash: hashPassword(password),
        interests: []
    };

    users.push(user);
    saveUsers(users);
    showAuthMessage("");

    // Show interests setup screen instead of entering app directly
    saveCurrentUser(user);
    showInterestsSetupScreen();
}

function loginUser() {
    const email = normalizeEmail(document.getElementById("loginEmail")?.value);
    const password = document.getElementById("loginPassword")?.value || "";
    const users = loadUsers();
    const match = users.find((user) => user.email === email);

    if (!match || match.passwordHash !== hashPassword(password)) {
        showAuthMessage("Invalid email or password.");
        return;
    }

    showAuthMessage("");
    enterApp(match);
}

function logoutUser() {
    saveCurrentUser(null);
    setAppState(createEmptyAppState());
    activeUnitRef = null;
    activeStudyUnitId = null;
    document.getElementById("appShell").style.display = "none";
    document.getElementById("authScreen").style.display = "flex";
    showAuthTab("login");
}

function showInterestsSetupScreen() {
    document.getElementById("authScreen").style.display = "none";
    document.getElementById("interestsScreen").style.display = "flex";
    renderInterestTagsForSetup();
}

function renderInterestTagsForSetup() {
    const container = document.getElementById("interestTagsContainer");
    if (!container) return;

    container.innerHTML = PREDEFINED_INTERESTS.map(tag => `
        <div class="interest-tag" onclick="toggleInterestTag('${tag}')">
            <span class="interest-tag-label">${tag}</span>
        </div>
    `).join("");

    renderCustomInterestsList();
}

function toggleInterestTag(tag) {
    if (!currentUser) return;

    if (!currentUser.interests) {
        currentUser.interests = [];
    }

    const index = currentUser.interests.indexOf(tag);
    if (index > -1) {
        currentUser.interests.splice(index, 1);
    } else {
        currentUser.interests.push(tag);
    }

    renderInterestTagsForSetup();
}

function addCustomInterest() {
    const input = document.getElementById("customInterestInput");
    if (!input || !input.value.trim()) return;

    const tag = input.value.trim();

    if (!currentUser) return;
    if (!currentUser.interests) {
        currentUser.interests = [];
    }

    if (currentUser.interests.includes(tag) || PREDEFINED_INTERESTS.includes(tag)) {
        showInterestMessage("This interest is already added.", true);
        return;
    }

    currentUser.interests.push(tag);
    input.value = "";
    renderInterestTagsForSetup();
    showInterestMessage("", false);
}

function renderCustomInterestsList() {
    const container = document.getElementById("interestTagsContainer");
    if (!container) return;

    const customInterests = (currentUser?.interests || []).filter(
        interest => !PREDEFINED_INTERESTS.includes(interest)
    );

    if (customInterests.length > 0) {
        const customHtml = customInterests.map(tag => `
            <div class="interest-tag selected" onclick="toggleInterestTag('${escapeHtml(tag)}')">
                <span class="interest-tag-label">${escapeHtml(tag)}</span>
                <span class="interest-tag-remove">×</span>
            </div>
        `).join("");

        container.innerHTML = PREDEFINED_INTERESTS.map(tag => {
            const selected = currentUser?.interests?.includes(tag) ? " selected" : "";
            return `
                <div class="interest-tag${selected}" onclick="toggleInterestTag('${tag}')">
                    <span class="interest-tag-label">${tag}</span>
                    ${selected ? '<span class="interest-tag-remove">×</span>' : ''}
                </div>
            `;
        }).join("") + customHtml;
    } else {
        container.innerHTML = PREDEFINED_INTERESTS.map(tag => {
            const selected = currentUser?.interests?.includes(tag) ? " selected" : "";
            return `
                <div class="interest-tag${selected}" onclick="toggleInterestTag('${tag}')">
                    <span class="interest-tag-label">${tag}</span>
                    ${selected ? '<span class="interest-tag-remove">×</span>' : ''}
                </div>
            `;
        }).join("");
    }
}

function showInterestMessage(message, isError = true) {
    const el = document.getElementById("interestsMessage");
    if (!el) return;
    el.style.display = message ? "block" : "none";
    el.textContent = message;
    el.style.borderLeftColor = isError ? "#d97d6e" : "var(--accent)";
}

function completeInterestsSetup() {
    if (!currentUser?.interests || currentUser.interests.length === 0) {
        showInterestMessage("Please select at least one interest.", true);
        return;
    }

    // Update the user in the users list
    const users = loadUsers();
    const userIndex = users.findIndex(u => u.id === currentUser.id);
    if (userIndex > -1) {
        users[userIndex].interests = currentUser.interests;
        saveUsers(users);
    }

    saveCurrentUser(currentUser);
    document.getElementById("interestsScreen").style.display = "none";
    enterApp(currentUser);
}

function showEditInterestsModal() {
    if (!currentUser) return;

    const modal = document.createElement("div");
    modal.id = "editInterestsModal";
    modal.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0,0,0,0.5);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
    `;

    const content = document.createElement("div");
    content.style.cssText = `
        background: white;
        border-radius: 14px;
        padding: 30px;
        max-width: 500px;
        width: 90%;
        max-height: 80vh;
        overflow-y: auto;
    `;

    content.innerHTML = `
        <h2 style="margin-bottom: 15px;">Edit Your Interests</h2>
        <div id="editInterestTagsContainer" class="interest-tags-container"></div>
        <div class="form-group" style="margin-top: 20px;">
            <label class="form-label">Add Custom Interest</label>
            <div style="display: flex; gap: 10px;">
                <input class="form-control" id="editCustomInterestInput" type="text" placeholder="Type a new interest...">
                <button class="btn btn-secondary" type="button" onclick="addEditCustomInterest()">Add</button>
            </div>
        </div>
        <div style="display: flex; gap: 10px; margin-top: 20px;">
            <button class="btn" type="button" onclick="saveEditedInterests()" style="flex: 1;">Save Changes</button>
            <button class="btn btn-secondary" type="button" onclick="closeEditInterestsModal()" style="flex: 1;">Cancel</button>
        </div>
    `;

    modal.appendChild(content);
    document.body.appendChild(modal);

    renderEditInterestTags();
}

function renderEditInterestTags() {
    const container = document.getElementById("editInterestTagsContainer");
    if (!container) return;

    container.innerHTML = PREDEFINED_INTERESTS.map(tag => {
        const selected = currentUser?.interests?.includes(tag) ? " selected" : "";
        return `
            <div class="interest-tag${selected}" onclick="toggleEditInterestTag('${tag}')">
                <span class="interest-tag-label">${tag}</span>
                ${selected ? '<span class="interest-tag-remove">×</span>' : ''}
            </div>
        `;
    }).join("");

    const customInterests = (currentUser?.interests || []).filter(
        interest => !PREDEFINED_INTERESTS.includes(interest)
    );

    if (customInterests.length > 0) {
        const customHtml = customInterests.map(tag => `
            <div class="interest-tag selected" onclick="toggleEditInterestTag('${escapeHtml(tag)}')">
                <span class="interest-tag-label">${escapeHtml(tag)}</span>
                <span class="interest-tag-remove">×</span>
            </div>
        `).join("");
        container.innerHTML += customHtml;
    }
}

function toggleEditInterestTag(tag) {
    if (!currentUser) return;

    if (!currentUser.interests) {
        currentUser.interests = [];
    }

    const index = currentUser.interests.indexOf(tag);
    if (index > -1) {
        currentUser.interests.splice(index, 1);
    } else {
        currentUser.interests.push(tag);
    }

    renderEditInterestTags();
}

function addEditCustomInterest() {
    const input = document.getElementById("editCustomInterestInput");
    if (!input || !input.value.trim()) return;

    const tag = input.value.trim();

    if (!currentUser) return;
    if (!currentUser.interests) {
        currentUser.interests = [];
    }

    if (currentUser.interests.includes(tag) || PREDEFINED_INTERESTS.includes(tag)) {
        return;
    }

    currentUser.interests.push(tag);
    input.value = "";
    renderEditInterestTags();
}

function saveEditedInterests() {
    // Update the user in the users list
    const users = loadUsers();
    const userIndex = users.findIndex(u => u.id === currentUser.id);
    if (userIndex > -1) {
        users[userIndex].interests = currentUser.interests;
        saveUsers(users);
    }

    saveCurrentUser(currentUser);
    closeEditInterestsModal();
    renderProfileInterests();
}

function closeEditInterestsModal() {
    const modal = document.getElementById("editInterestsModal");
    if (modal) {
        modal.remove();
    }
}

function renderProfileInterests() {
    const container = document.getElementById("profileInterestsTags");
    if (!container || !currentUser?.interests) return;

    if (currentUser.interests.length === 0) {
        container.innerHTML = '<p style="color: var(--text-light); font-size: 14px;">No interests selected yet.</p>';
        return;
    }

    container.innerHTML = currentUser.interests.map(tag => `
        <div class="interest-tag-badge">
            ${escapeHtml(tag)}
        </div>
    `).join("");
}

function logoutUser() {
    saveCurrentUser(null);
    setAppState(createEmptyAppState());
    activeUnitRef = null;
    activeStudyUnitId = null;
    document.getElementById("appShell").style.display = "none";
    document.getElementById("authScreen").style.display = "flex";
    showAuthTab("login");
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[char]));
}

function findSubject(subjectId) {
    return appState.subjects.find((subject) => subject.id === subjectId) || null;
}

function findUnit(unitId) {
    for (const subject of appState.subjects) {
        const unit = subject.units.find((entry) => entry.id === unitId);
        if (unit) {
            return { subject, unit };
        }
    }
    return null;
}

function toTitleCase(value) {
    return String(value || "").replace(/\w\S*/g, (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
}

function getMeaningfulTokens(text) {
    const stopWords = new Set([
        "the", "a", "an", "of", "to", "in", "on", "at", "for", "and", "or", "but", "with", "by", "from", "is", "are",
        "was", "were", "be", "been", "being", "what", "which", "who", "whom", "whose", "when", "where", "why", "how",
        "does", "do", "did", "can", "could", "should", "would", "may", "might", "will", "shall", "this", "that", "these",
        "those", "into", "about", "than", "then", "them", "they", "their", "there", "your", "you", "under", "through",
        "using", "used", "use", "each", "such", "also", "only", "most", "more", "less", "very", "have", "has", "had"
    ]);

    return String(text || "")
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((token) => token.length > 2 && !stopWords.has(token));
}

function buildConceptLabel(questionText, correctOption) {
    const questionTokens = getMeaningfulTokens(questionText).slice(0, 4);
    if (questionTokens.length) {
        return toTitleCase(questionTokens.join(" "));
    }

    const answerTokens = getMeaningfulTokens(correctOption).slice(0, 4);
    if (answerTokens.length) {
        return toTitleCase(answerTokens.join(" "));
    }

    return "Core concept review";
}

function getUserContextForLLM() {
    if (!currentUser) {
        return {
            interests: [],
            grade: "",
            interests_str: ""
        };
    }

    const interests = currentUser.interests || [];
    const grade = currentUser.meta || "";

    return {
        interests,
        grade,
        interests_str: interests.length > 0 ? interests.join(", ") : "general interests"
    };
}

function summarizeWeakConcepts(questions, answers) {
    const concepts = [];

    questions.forEach((question, index) => {
        if (answers[index] === question.ans) return;

        concepts.push({
            label: buildConceptLabel(question.q, question.opts[question.ans]),
            prompt: question.q,
            correctAnswer: question.opts[question.ans]
        });
    });

    const deduped = [];
    const seen = new Set();

    concepts.forEach((concept) => {
        const key = concept.label.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        deduped.push(concept);
    });

    return deduped.slice(0, 5);
}

function doesAttemptMatchUnit(attempt, subject, unit) {
    return attempt && (
        attempt.unitId === unit.id ||
        (attempt.subjectId === subject.id && String(attempt.unit || "") === unit.name) ||
        (String(attempt.subject || "") === subject.name && String(attempt.unit || "") === unit.name)
    );
}

function getAttemptsForUnit(subject, unit) {
    return (appState.quizAttempts || []).filter((attempt) => doesAttemptMatchUnit(attempt, subject, unit));
}

function calculateAccuracy(attempts) {
    const totals = attempts.reduce((sum, attempt) => {
        sum.correct += Number(attempt.correctAnswers || 0);
        sum.questions += Number(attempt.totalQuestions || 0);
        return sum;
    }, { correct: 0, questions: 0 });

    return {
        accuracy: totals.questions ? Math.round((totals.correct / totals.questions) * 100) : null,
        correct: totals.correct,
        questions: totals.questions,
        attempts: attempts.length
    };
}

function calculateWeightedAccuracy(attempts) {
    if (!attempts.length) {
        return {
            accuracy: null,
            attempts: 0
        };
    }

    const ordered = [...attempts].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    let weightedScore = 0;
    let totalWeight = 0;

    ordered.forEach((attempt, index) => {
        const weight = index + 1;
        weightedScore += Number(attempt.score || 0) * weight;
        totalWeight += weight;
    });

    return {
        accuracy: totalWeight ? Math.round(weightedScore / totalWeight) : null,
        attempts: ordered.length
    };
}

function hasPerfectFinalEvaluation(subject) {
    return (appState.quizAttempts || []).some((attempt) => (
        (attempt.subjectId === subject.id || String(attempt.subject || "") === subject.name) &&
        attempt.isFinalEvaluation &&
        Number(attempt.score || 0) === 100
    ));
}

function getSubjectAccuracy(subject) {
    const attempts = (appState.quizAttempts || []).filter((attempt) => (
        attempt.subjectId === subject.id || String(attempt.subject || "") === subject.name
    ));
    const weighted = calculateWeightedAccuracy(attempts);

    if (hasPerfectFinalEvaluation(subject)) {
        return {
            accuracy: 100,
            attempts: weighted.attempts,
            isMastered: true
        };
    }

    return {
        accuracy: weighted.accuracy,
        attempts: weighted.attempts,
        isMastered: false
    };
}

function getRecommendedQuizFocus(subjectId, currentUnitId) {
    const attempts = (appState.quizAttempts || []).filter((attempt) => (
        attempt.subjectId === subjectId || attempt.unitId === currentUnitId
    ));

    const concepts = [];
    const seen = new Set();

    attempts.forEach((attempt) => {
        const weakConcepts = Array.isArray(attempt.weakConcepts) ? attempt.weakConcepts : [];
        weakConcepts.forEach((concept) => {
            const label = typeof concept === "string" ? concept : concept && concept.label;
            if (!label) return;
            const key = String(label).toLowerCase();
            if (seen.has(key)) return;
            seen.add(key);
            concepts.push(String(label));
        });
    });

    return concepts.slice(0, 5);
}

function renderQuizInsights(concepts, score) {
    const container = document.getElementById("quizInsightsContainer");
    if (!container) return;

    if (quizState.isFinalEvaluation && score === 100) {
        container.innerHTML = `
            <div class="quiz-insights-card">
                <div class="quiz-insights-title">Subject Mastery Unlocked</div>
                <div class="quiz-insights-copy">Perfect final evaluation. This subject now shows full mastery on the profile page, while unit bars still reflect how each unit has been performing over time.</div>
            </div>
        `;
        return;
    }

    if (!concepts.length) {
        container.innerHTML = `
            <div class="quiz-insights-card">
                <div class="quiz-insights-title">Momentum Check</div>
                <div class="quiz-insights-copy">Strong round. There are no urgent weak concepts from this quiz, so the next one can stay broad and keep reinforcing the full unit.</div>
            </div>
        `;
        return;
    }

    const intro = score >= 70
        ? "A few ideas are still worth tightening up. These will be prioritized in your next quiz for this subject when the source material supports them."
        : "These are the main concepts to revisit next. Future quizzes for this subject will deliberately bring them back so the student gets another shot at them.";

    container.innerHTML = `
        <div class="quiz-insights-card">
            <div class="quiz-insights-title">Key Concepts To Revisit</div>
            <div class="quiz-insights-copy">${escapeHtml(intro)}</div>
            <div class="quiz-insights-list">
                ${concepts.map((concept) => `<div class="quiz-insight-chip">${escapeHtml(typeof concept === "string" ? concept : concept.label)}</div>`).join("")}
            </div>
        </div>
    `;
}

function renderProfileProgress() {
    const profileSubjects = document.getElementById("profileSubjects");
    if (!profileSubjects) return;

    if (!appState.subjects.length) {
        profileSubjects.innerHTML = `<div class="profile-empty">No subjects yet. Add a subject and take a few quizzes to build a mastery dashboard.</div>`;
        return;
    }

    profileSubjects.innerHTML = appState.subjects.map((subject) => {
        const subjectStats = getSubjectAccuracy(subject);
        const subjectAccuracy = subjectStats.accuracy ?? 0;

        const unitsMarkup = (subject.units || []).map((unit) => {
            const unitStats = calculateWeightedAccuracy(getAttemptsForUnit(subject, unit));
            const unitAccuracy = unitStats.accuracy ?? 0;
            const unitMeta = unitStats.attempts
                ? `${unitStats.accuracy}% weighted across ${unitStats.attempts} ${unitStats.attempts === 1 ? "quiz" : "quizzes"}`
                : "No quiz data yet";

            return `
                <div class="profile-unit-row">
                    <div class="profile-unit-head">
                        <div class="profile-unit-name">${escapeHtml(unit.name)}</div>
                        <div class="profile-unit-stat">${escapeHtml(unitMeta)}</div>
                    </div>
                    <div class="profile-progress-track">
                        <div class="profile-progress-fill" style="width: ${unitAccuracy}%;"></div>
                    </div>
                </div>
            `;
        }).join("");

        const subjectMeta = subjectStats.isMastered
            ? "100% mastered via perfect final evaluation"
            : subjectStats.attempts
                ? `${subjectStats.accuracy}% weighted by recent quizzes`
                : "No quiz attempts yet for this subject";

        return `
            <div class="profile-progress-card">
                <div class="profile-progress-head">
                    <div class="profile-progress-title">${escapeHtml(subject.emoji || DEFAULT_EMOJI)} ${escapeHtml(subject.name)}</div>
                    <div class="profile-progress-stat">${escapeHtml(subjectMeta)}</div>
                </div>
                <div class="profile-progress-track">
                    <div class="profile-progress-fill" style="width: ${subjectAccuracy}%;"></div>
                </div>
                <div class="profile-progress-subcopy">Recent quizzes count more than older ones, and a perfect final evaluation unlocks full subject mastery.</div>
                <div class="profile-unit-list">
                    ${unitsMarkup || `<div class="profile-empty">Add units to start measuring progress inside this subject.</div>`}
                </div>
            </div>
        `;
    }).join("");
}

function getQuizSubjectOptions() {
    return appState.subjects.filter((subject) => Array.isArray(subject.units) && subject.units.length > 0);
}

function findQuizSubjectById(subjectId) {
    return appState.subjects.find((subject) => subject.id === subjectId) || null;
}

function getMindMapSubjectOptions() {
    return getQuizSubjectOptions();
}

function findMindMapSubjectById(subjectId) {
    return findQuizSubjectById(subjectId);
}

function getTeachBackSubjectOptions() {
    return getQuizSubjectOptions();
}

function findTeachBackSubjectById(subjectId) {
    return findQuizSubjectById(subjectId);
}

function getMnemonicSubjectOptions() {
    return getQuizSubjectOptions();
}

function findMnemonicSubjectById(subjectId) {
    return findQuizSubjectById(subjectId);
}

function getPodcastSubjectOptions() {
    return getQuizSubjectOptions();
}

function findPodcastSubjectById(subjectId) {
    return findQuizSubjectById(subjectId);
}

function updateQuizSourceMeta() {
    const subjectId = document.getElementById("quizSubject")?.value || "";
    const unitId = document.getElementById("quizUnit")?.value || "";
    const meta = document.getElementById("quizSourceMeta");
    if (!meta) return;

    if (!subjectId) {
        meta.textContent = "Choose a subject and unit from your library. Quizzes only use extracted PDF, DOCX, or text content.";
        return;
    }

    if (!unitId) {
        meta.textContent = "Choose a unit for focused practice, or choose All Units for a final evaluation across the full subject.";
        return;
    }

    if (unitId === "__all_units__") {
        const subject = findQuizSubjectById(subjectId);
        const unitsWithNotes = subject ? subject.units.filter((unit) => String(unit.notes || "").trim()) : [];
        meta.textContent = unitsWithNotes.length
            ? `Final evaluation mode: ${unitsWithNotes.length} uploaded ${unitsWithNotes.length === 1 ? "unit" : "units"} will be combined, and a perfect score unlocks full subject mastery.`
            : "Add notes to one or more units in this subject before running the final evaluation.";
        return;
    }

    const match = findUnit(unitId);
    if (!match) {
        meta.textContent = "That unit could not be found. Try reselecting it.";
        return;
    }

    meta.textContent = match.unit.notes.trim()
        ? `Ready to generate from ${match.unit.notes.trim().length} characters of extracted text in ${match.unit.name}.`
        : `No extracted text found in ${match.unit.name} yet. Import a PDF, DOCX, or TXT in Library first.`;
}

function sanitizeQuizQuestions(rawQuestions) {
    if (!Array.isArray(rawQuestions)) {
        throw new Error("Quiz generator did not return a question list.");
    }

    const sanitized = rawQuestions.map((entry) => {
        const question = entry && typeof entry.question === "string" ? entry.question.trim() : "";
        const options = Array.isArray(entry && entry.options)
            ? entry.options.map((option) => String(option || "").trim()).filter(Boolean)
            : [];
        const answerIndex = Number.isInteger(entry && entry.answerIndex) ? entry.answerIndex : -1;

        if (!question || options.length !== 4 || answerIndex < 0 || answerIndex >= options.length) {
            return null;
        }

        return {
            q: question,
            opts: options,
            ans: answerIndex
        };
    }).filter(Boolean);

    if (sanitized.length < 3) {
        throw new Error("Not enough valid quiz questions were generated from the uploaded content.");
    }

    return sanitized;
}

function extractJsonArray(text) {
    const trimmed = String(text || "").trim();
    const directMatch = trimmed.match(/\[[\s\S]*\]/);
    if (!directMatch) {
        throw new Error("Quiz generator returned an invalid format.");
    }

    return JSON.parse(directMatch[0]);
}

async function generateQuizFromUnit(match) {
    const sourceText = (match.unit.notes || "").trim();
    const remediationFocus = getRecommendedQuizFocus(match.subject.id, match.unit.id);
    if (!sourceText) {
        throw new Error("Import a PDF, DOCX, or TXT for this unit before generating a quiz.");
    }

    if (!GROQ_API_KEY) {
        throw new Error("Groq API key is missing in the code.");
    }

    const userContext = getUserContextForLLM();

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${GROQ_API_KEY}`
        },
        body: JSON.stringify({
            model: DEFAULT_GROQ_MODEL,
            temperature: 0.2,
            messages: [
                {
                    role: "system",
                    content: [
                        "You create multiple-choice quizzes for students.",
                        "Use only the provided extracted study material.",
                        "Do not use outside knowledge, web knowledge, or assumptions.",
                        "If the material is insufficient, still stay inside the material and make the best answerable questions possible.",
                        "If weak concepts from previous quizzes are provided and they are supported by the extracted material, prioritize reinforcing them in 2 or more questions.",
                        "PERSONALIZATION: The student's interests are: " + userContext.interests_str + ". The student is in: " + userContext.grade + ".",
                        "When creating questions, try to relate them to the student's interests where naturally possible from the material.",
                        "Return only valid JSON.",
                        "Return exactly an array of 5 objects.",
                        "Each object must have: question, options, answerIndex.",
                        "options must be an array of exactly 4 short strings.",
                        "answerIndex must be a 0-based integer."
                    ].join(" ")
                },
                {
                    role: "user",
                    content: [
                        `Subject: ${match.subject.name}`,
                        `Unit: ${match.unit.name}`,
                        `Student Interests: ${userContext.interests_str}`,
                        `Student Grade/Level: ${userContext.grade}`,
                        `Priority concepts from earlier quizzes in this subject: ${remediationFocus.length ? remediationFocus.join(", ") : "None yet"}`,
                        "",
                        "Create a personalized quiz for this student using only the extracted study material below.",
                        "Tailor the questions to their interests and grade level where appropriate.",
                        "Use the priority concepts only when they are genuinely supported by the extracted material.",
                        "Do not mention information that is not explicitly supported by the material.",
                        "",
                        "Extracted study material:",
                        sourceText
                    ].join("\n")
                }
            ]
        })
    });

    const data = await response.json();
    if (!response.ok) {
        const message = data && data.error && data.error.message ? data.error.message : "Groq request failed.";
        throw new Error(message);
    }

    const reply = data && data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content
        : "";

    return {
        questions: sanitizeQuizQuestions(extractJsonArray(reply)),
        focusConcepts: remediationFocus
    };
}

async function generateSubjectFinalEvaluation(subject) {
    const unitsWithNotes = (subject.units || []).filter((unit) => String(unit.notes || "").trim());
    if (!unitsWithNotes.length) {
        throw new Error("Import notes into at least one unit before running a final evaluation.");
    }

    if (!GROQ_API_KEY) {
        throw new Error("Groq API key is missing in the code.");
    }

    const remediationFocus = getRecommendedQuizFocus(subject.id, "");
    const compiledSource = unitsWithNotes.map((unit) => [
        `Unit: ${unit.name}`,
        unit.notes.trim()
    ].join("\n")).join("\n\n---\n\n");

    const userContext = getUserContextForLLM();

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${GROQ_API_KEY}`
        },
        body: JSON.stringify({
            model: DEFAULT_GROQ_MODEL,
            temperature: 0.2,
            messages: [
                {
                    role: "system",
                    content: [
                        "You create cumulative subject evaluations for students.",
                        "Use only the provided extracted study material.",
                        "Do not use outside knowledge, web knowledge, or assumptions.",
                        "Cover multiple units when the material allows it.",
                        "If weak concepts from previous quizzes are provided and they are supported by the extracted material, prioritize reinforcing them in some questions.",
                        "PERSONALIZATION: The student's interests are: " + userContext.interests_str + ". The student is in: " + userContext.grade + ".",
                        "When creating questions, try to relate them to the student's interests where naturally possible from the material.",
                        "Return only valid JSON.",
                        "Return exactly an array of 7 objects.",
                        "Each object must have: question, options, answerIndex.",
                        "options must be an array of exactly 4 short strings.",
                        "answerIndex must be a 0-based integer."
                    ].join(" ")
                },
                {
                    role: "user",
                    content: [
                        `Subject: ${subject.name}`,
                        `Student Interests: ${userContext.interests_str}`,
                        `Student Grade/Level: ${userContext.grade}`,
                        `Included units: ${unitsWithNotes.map((unit) => unit.name).join(", ")}`,
                        `Priority concepts from earlier quizzes in this subject: ${remediationFocus.length ? remediationFocus.join(", ") : "None yet"}`,
                        "",
                        "Create a personalized final evaluation for the full subject using all extracted material below.",
                        "Tailor the questions to the student's interests and grade level where appropriate.",
                        "Spread questions across the subject instead of staying inside just one unit.",
                        "Use the priority concepts only when they are genuinely supported by the extracted material.",
                        "Do not mention information that is not explicitly supported by the material.",
                        "",
                        "Extracted study material:",
                        compiledSource
                    ].join("\n")
                }
            ]
        })
    });

    const data = await response.json();
    if (!response.ok) {
        const message = data && data.error && data.error.message ? data.error.message : "Groq request failed.";
        throw new Error(message);
    }

    const reply = data && data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content
        : "";

    return {
        questions: sanitizeQuizQuestions(extractJsonArray(reply)),
        focusConcepts: remediationFocus,
        sourceLabel: `${unitsWithNotes.length} uploaded ${unitsWithNotes.length === 1 ? "unit" : "units"} across ${subject.name}`
    };
}

function extractJsonObject(text) {
    const trimmed = String(text || "").trim();
    const directMatch = trimmed.match(/\{[\s\S]*\}/);
    if (!directMatch) {
        throw new Error("Mind map generator returned an invalid format.");
    }

    return JSON.parse(directMatch[0]);
}

function sanitizeMindMapData(rawMap) {
    const title = rawMap && typeof rawMap.title === "string" ? rawMap.title.trim() : "";
    const overview = rawMap && typeof rawMap.overview === "string" ? rawMap.overview.trim() : "";
    const branches = Array.isArray(rawMap && rawMap.branches) ? rawMap.branches : [];

    const sanitizedBranches = branches.map((branch, index) => {
        const label = branch && typeof branch.label === "string" ? branch.label.trim() : "";
        const mnemonic = branch && typeof branch.mnemonic === "string" ? branch.mnemonic.trim() : "";
        const mnemonicHint = branch && typeof branch.mnemonicHint === "string" ? branch.mnemonicHint.trim() : "";
        const details = Array.isArray(branch && branch.details)
            ? branch.details.map((detail) => {
                const detailLabel = detail && typeof detail.label === "string" ? detail.label.trim() : "";
                const detailSummary = detail && typeof detail.summary === "string" ? detail.summary.trim() : "";
                return detailLabel && detailSummary ? { label: detailLabel, summary: detailSummary } : null;
            }).filter(Boolean).slice(0, 5)
            : [];
        const points = Array.isArray(branch && branch.points)
            ? branch.points.map((point) => String(point || "").trim()).filter(Boolean).slice(0, 5)
            : [];

        const finalDetails = details.length
            ? details
            : points.map((point) => ({ label: point, summary: point }));

        if (!label || finalDetails.length < 2) {
            return null;
        }

        return {
            id: `branch-${index + 1}`,
            label,
            mnemonic,
            mnemonicHint,
            details: finalDetails
        };
    }).filter(Boolean).slice(0, 6);

    if (!title || !overview || sanitizedBranches.length < 3) {
        throw new Error("Not enough valid mind map structure was generated from the uploaded content.");
    }

    return {
        title,
        overview,
        branches: sanitizedBranches
    };
}

async function generateMindMapData(match) {
    const sourceText = (match.unit.notes || "").trim();
    if (!sourceText) {
        throw new Error("Import a PDF, DOCX, or TXT for this unit before generating a mind map.");
    }

    if (!GROQ_API_KEY) {
        throw new Error("Groq API key is missing in the code.");
    }

    const userContext = getUserContextForLLM();

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${GROQ_API_KEY}`
        },
        body: JSON.stringify({
            model: DEFAULT_GROQ_MODEL,
            temperature: 0.2,
            messages: [
                {
                    role: "system",
                    content: [
                        "You create study mind maps for students.",
                        "Use only the provided extracted study material.",
                        "Do not use outside knowledge, web knowledge, or assumptions.",
                        "PERSONALIZATION: The student's interests are: " + userContext.interests_str + ". The student is in: " + userContext.grade + ".",
                        "When creating branches and mnemonics, try to relate them to the student's interests where naturally possible from the material.",
                        "Return only valid JSON.",
                        "Return one object with keys: title, overview, and branches.",
                        "This is a joint mind-map plus mnemonic output. Mnemonics must be integrated into branch nodes instead of returned separately.",
                        "branches must be an array of 4 to 6 objects.",
                        "Each branch object must have: label, mnemonic, mnemonicHint, and details.",
                        "details must be an array of 2 to 5 objects.",
                        "Each detail object must have: label and summary.",
                        "Add a mnemonic only when the branch contains a sequence, grouped list, story arc, or another pattern worth memorizing.",
                        "If a mnemonic is not needed for that branch, use an empty string for mnemonic and explain that briefly in mnemonicHint.",
                        "overview should be one short sentence on how to study this map."
                    ].join(" ")
                },
                {
                    role: "user",
                    content: [
                        `Subject: ${match.subject.name}`,
                        `Unit: ${match.unit.name}`,
                        `Student Interests: ${userContext.interests_str}`,
                        `Student Grade/Level: ${userContext.grade}`,
                        "",
                        "Create a personalized study mind map using only the extracted study material below.",
                        "Tailor it to the student's interests and grade level where appropriate.",
                        "Build it as a dynamic learning artifact: central topic, branch topics, and detailed concepts under each branch.",
                        "Embed mnemonics directly into branch nodes when they genuinely help memory.",
                        "The title should be short and specific to the unit.",
                        "Do not include any idea that is not supported by the material.",
                        "",
                        "Extracted study material:",
                        sourceText
                    ].join("\n")
                }
            ]
        })
    });

    const data = await response.json();
    if (!response.ok) {
        const message = data && data.error && data.error.message ? data.error.message : "Groq request failed.";
        throw new Error(message);
    }

    const reply = data && data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content
        : "";

    return sanitizeMindMapData(extractJsonObject(reply));
}

function sanitizeTeachBackPlan(rawResult) {
    if (!rawResult || typeof rawResult !== "object" || Array.isArray(rawResult)) {
        throw new Error("Teach Back planner returned an invalid format.");
    }

    const overview = typeof rawResult.overview === "string" ? rawResult.overview.trim() : "";
    const topics = Array.isArray(rawResult.topics) ? rawResult.topics.map((topic) => {
        const title = topic && typeof topic.title === "string" ? topic.title.trim() : "";
        const explanation = topic && typeof topic.explanation === "string" ? topic.explanation.trim() : "";
        const question = topic && typeof topic.question === "string" ? topic.question.trim() : "";

        if (!title || !explanation || !question) {
            return null;
        }

        return { title, explanation, question };
    }).filter(Boolean).slice(0, 6) : [];

    if (!overview || topics.length < 2) {
        throw new Error("Teach Back planner did not return enough usable topics.");
    }

    return { overview, topics };
}

async function generateTeachBackPlan(match) {
    const sourceText = (match.unit.notes || "").trim();
    if (!sourceText) {
        throw new Error("Import a PDF, DOCX, or TXT for this unit before using Teach Back.");
    }

    if (!GROQ_API_KEY) {
        throw new Error("Groq API key is missing in the code.");
    }

    const userContext = getUserContextForLLM();

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${GROQ_API_KEY}`
        },
        body: JSON.stringify({
            model: DEFAULT_GROQ_MODEL,
            temperature: 0.3,
            messages: [
                {
                    role: "system",
                    content: [
                        "You design guided teach-back sessions for students.",
                        "Use only the extracted study material as the source of truth.",
                        "Do not use outside knowledge or assumptions.",
                        "PERSONALIZATION: The student's interests are: " + userContext.interests_str + ". The student is in: " + userContext.grade + ".",
                        "When possible, use examples and contexts that relate to the student's interests.",
                        "Return only valid JSON.",
                        "Return one object with keys: overview, topics.",
                        "topics must be an array of 3 to 5 objects.",
                        "Each topic object must have: title, explanation, question.",
                        "Order topics from foundational to more applied.",
                        "explanation should be a concise tutor explanation in 2 to 4 sentences.",
                        "question should force the student to apply understanding instead of simply repeat a definition.",
                        "The question must directly assess the exact ideas already taught inside the explanation.",
                        "Do not ask about concepts, comparisons, or extensions that were not clearly covered in the explanation text for that topic."
                    ].join(" ")
                },
                {
                    role: "user",
                    content: [
                        `Subject: ${match.subject.name}`,
                        `Unit: ${match.unit.name}`,
                        `Student Interests: ${userContext.interests_str}`,
                        `Student Grade/Level: ${userContext.grade}`,
                        "",
                        "Break this unit into a short teach-back pathway tailored to the student.",
                        "The pathway should help this student learn the unit one subtopic at a time.",
                        "Start with the most foundational idea and end with the most integrative or applied idea.",
                        "Each topic explanation should sound like a helpful tutor speaking directly to this student, using their interests where relevant.",
                        "Each topic question should invite the student to explain reasoning, relationships, mechanisms, steps, or application.",
                        "",
                        "Extracted study material:",
                        sourceText
                    ].join("\n")
                }
            ]
        })
    });

    const data = await response.json();
    if (!response.ok) {
        const message = data && data.error && data.error.message ? data.error.message : "Groq request failed.";
        throw new Error(message);
    }

    const reply = data && data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content
        : "";

    return sanitizeTeachBackPlan(extractJsonObject(reply));
}

function sanitizeTeachBackTurn(rawResult) {
    if (!rawResult || typeof rawResult !== "object" || Array.isArray(rawResult)) {
        throw new Error("Teach Back evaluator returned an invalid format.");
    }

    const understanding = typeof rawResult.understanding === "string" ? rawResult.understanding.trim() : "";
    const summary = typeof rawResult.summary === "string" ? rawResult.summary.trim() : "";
    const followUpQuestion = typeof rawResult.followUpQuestion === "string" ? rawResult.followUpQuestion.trim() : "";
    const readyToAdvance = Boolean(rawResult.readyToAdvance);
    const strengths = Array.isArray(rawResult.strengths)
        ? rawResult.strengths.map((item) => String(item || "").trim()).filter(Boolean).slice(0, 5)
        : [];
    const gaps = Array.isArray(rawResult.gaps)
        ? rawResult.gaps.map((item) => String(item || "").trim()).filter(Boolean).slice(0, 5)
        : [];
    const nextStep = typeof rawResult.nextStep === "string" ? rawResult.nextStep.trim() : "";

    if (!understanding || !summary || !nextStep) {
        throw new Error("Teach Back evaluator returned an incomplete result.");
    }

    return {
        understanding,
        summary,
        followUpQuestion,
        readyToAdvance,
        strengths,
        gaps,
        nextStep
    };
}

async function evaluateTeachBackTurn(match, topic, transcript) {
    const sourceText = (match.unit.notes || "").trim();
    if (!sourceText) {
        throw new Error("Import a PDF, DOCX, or TXT for this unit before using Teach Back.");
    }

    if (!GROQ_API_KEY) {
        throw new Error("Groq API key is missing in the code.");
    }

    const userContext = getUserContextForLLM();

    const conversation = (Array.isArray(transcript) ? transcript : []).map((entry) => {
        const role = entry && typeof entry.role === "string" ? entry.role.trim().toLowerCase() : "";
        const content = entry && typeof entry.content === "string" ? entry.content.trim() : "";
        if (!role || !content) {
            return null;
        }
        return `${role === "assistant" ? "Tutor" : "Student"}: ${content}`;
    }).filter(Boolean).join("\n\n");

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${GROQ_API_KEY}`
        },
        body: JSON.stringify({
            model: DEFAULT_GROQ_MODEL,
            temperature: 0.2,
            messages: [
                {
                    role: "system",
                    content: [
                        "You evaluate a student's teach-back response against provided study material.",
                        "Use only the extracted study material as the source of truth.",
                        "Do not use outside knowledge or assumptions.",
                        "PERSONALIZATION: The student's interests are: " + userContext.interests_str + ". The student is in: " + userContext.grade + ".",
                        "Tailor your feedback and follow-up questions to acknowledge the student's interests where relevant.",
                        "Return only valid JSON.",
                        "Return one object with keys: understanding, summary, strengths, gaps, followUpQuestion, readyToAdvance, nextStep.",
                        "understanding must be a short label such as Strong, Partial, or Needs support.",
                        "strengths and gaps must be arrays of short strings.",
                        "Set readyToAdvance to true when the student's answer is correct, mostly correct, or clearly shows they broadly understood the concept even if a few details are missing.",
                        "Only keep readyToAdvance false when the student missed the core idea, showed major confusion, or the answer is too vague to trust.",
                        "If the student has not shown enough understanding yet, readyToAdvance must be false and followUpQuestion must ask for clarification or application.",
                        "If the student is ready, readyToAdvance must be true and followUpQuestion may be an empty string.",
                        "Keep the tone supportive, specific, and concise."
                    ].join(" ")
                },
                {
                    role: "user",
                    content: [
                        `Subject: ${match.subject.name}`,
                        `Unit: ${match.unit.name}`,
                        `Student Interests: ${userContext.interests_str}`,
                        `Student Grade/Level: ${userContext.grade}`,
                        `Current subtopic: ${topic.title}`,
                        "",
                        "Evaluate the student's current understanding of this subtopic using the tutor explanation, the current question, and the conversation transcript.",
                        "Decide whether the student is ready to move on or whether one more clarification question is needed.",
                        "",
                        "Tutor explanation:",
                        topic.explanation,
                        "",
                        "Original question:",
                        topic.question,
                        "",
                        "Conversation transcript:",
                        conversation || "No conversation yet.",
                        "",
                        "Extracted study material:",
                        sourceText
                    ].join("\n")
                }
            ]
        })
    });

    const data = await response.json();
    if (!response.ok) {
        const message = data && data.error && data.error.message ? data.error.message : "Groq request failed.";
        throw new Error(message);
    }

    const reply = data && data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content
        : "";

    return sanitizeTeachBackTurn(extractJsonObject(reply));
}

function sanitizeMnemonicItems(rawItems) {
    if (!Array.isArray(rawItems)) {
        return [];
    }

    const items = rawItems.map((entry) => {
        const mnemonic = entry && typeof entry.mnemonic === "string" ? entry.mnemonic.trim() : "";
        const concept = entry && typeof entry.concept === "string" ? entry.concept.trim() : "";
        const breakdown = entry && typeof entry.breakdown === "string" ? entry.breakdown.trim() : "";
        const whyItWorks = entry && typeof entry.whyItWorks === "string" ? entry.whyItWorks.trim() : "";

        if (!mnemonic || !concept || !breakdown || !whyItWorks) {
            return null;
        }

        return { mnemonic, concept, breakdown, whyItWorks };
    }).filter(Boolean);

    const seen = new Set();
    return items.filter((item) => {
        const key = item.mnemonic.toLowerCase();
        if (seen.has(key)) {
            return false;
        }
        seen.add(key);
        return true;
    }).slice(0, 6);
}

function sanitizeMnemonicResult(rawResult) {
    if (!rawResult || typeof rawResult !== "object" || Array.isArray(rawResult)) {
        throw new Error("Mnemonic generator returned an invalid format.");
    }

    const needsMnemonic = Boolean(rawResult.needsMnemonic);
    const reason = typeof rawResult.reason === "string" ? rawResult.reason.trim() : "";
    const suggestion = typeof rawResult.suggestion === "string" ? rawResult.suggestion.trim() : "";
    const items = sanitizeMnemonicItems(rawResult.items);

    if (!reason) {
        throw new Error("Mnemonic generator returned an incomplete result.");
    }

    if (needsMnemonic && items.length < 1) {
        throw new Error("No good mnemonics were generated from the uploaded content.");
    }

    return {
        needsMnemonic,
        reason,
        suggestion,
        items
    };
}

function getMnemonicFocusKeywords(focus) {
    return String(focus || "")
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .map((token) => token.trim())
        .filter((token) => token.length > 2 && !["what", "with", "from", "that", "this", "help", "need", "mnemonic"].includes(token));
}

function buildMnemonicSourceText(sourceText, focus) {
    const normalized = String(sourceText || "").trim();
    const keywords = getMnemonicFocusKeywords(focus);

    if (!normalized || !keywords.length) {
        return normalized;
    }

    const paragraphs = normalized
        .split(/\n{2,}/)
        .map((paragraph) => paragraph.trim())
        .filter(Boolean);

    if (!paragraphs.length) {
        return normalized;
    }

    const ranked = paragraphs
        .map((paragraph, index) => {
            const lowered = paragraph.toLowerCase();
            const score = keywords.reduce((total, keyword) => total + (lowered.includes(keyword) ? 1 : 0), 0);
            return { paragraph, index, score };
        })
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score || a.index - b.index);

    if (!ranked.length) {
        return normalized;
    }

    const selected = ranked.slice(0, 4).map((entry) => entry.paragraph);
    const excerpt = selected.join("\n\n");
    return excerpt.length >= 500 ? excerpt : normalized;
}

async function requestMnemonicData(match, focus, requireFocusedMnemonic = false) {
    const sourceText = (match.unit.notes || "").trim();
    if (!sourceText) {
        throw new Error("Import a PDF, DOCX, or TXT for this unit before generating mnemonics.");
    }

    if (!GROQ_API_KEY) {
        throw new Error("Groq API key is missing in the code.");
    }

    const mnemonicSource = buildMnemonicSourceText(sourceText, focus);
    const userContext = getUserContextForLLM();

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${GROQ_API_KEY}`
        },
        body: JSON.stringify({
            model: DEFAULT_GROQ_MODEL,
            temperature: 0.45,
            messages: [
                {
                    role: "system",
                    content: [
                        "You create memorable study mnemonics for students.",
                        "Use only the provided extracted study material.",
                        "Do not use outside knowledge or unsupported facts.",
                        "Only create mnemonics when the material clearly contains something mnemonic-worthy, such as a sequence, grouped list, stages, causes, classifications, formula parts, or a memorable storyline.",
                        requireFocusedMnemonic
                            ? "A student focus request was provided. If it points to a real concept, list, source, classification, or explanation in the source text, you must create at least one useful mnemonic for it instead of refusing."
                            : "If the material does not clearly need a mnemonic, say so instead of forcing one.",
                        "Prefer vivid, fun, catchy, easy-to-recall mnemonics over random acronyms.",
                        "Good mnemonics should feel like short memorable phrases or clean acronyms that make sense to a student.",
                        "Bad mnemonics are random words, awkward phrases, or letter mappings that do not clearly match the source material.",
                        "The mnemonic must stay context-aware: it should reflect the actual topic the student asked about and the exact terms found in the source text.",
                        "If the student asks for types, categories, named reactions, stages, sources, or classifications, the mnemonic should map to those exact names rather than unrelated observations from the chapter.",
                        "Only return needsMnemonic false when the source is mainly asking for a process, worked method, derivation, or practice skill and a mnemonic would not genuinely help.",
                        "If an acronym is used, it must map cleanly to the actual source material.",
                        "PERSONALIZATION: The student's interests are: " + userContext.interests_str + ". The student is in: " + userContext.grade + ".",
                        "When possible, use contexts, references, or examples that relate to the student's interests.",
                        "Return only valid JSON.",
                        "Return one object with keys: needsMnemonic, reason, suggestion, items.",
                        "needsMnemonic must be true or false.",
                        "reason must briefly explain whether a mnemonic is appropriate from the source text.",
                        "suggestion must briefly suggest what the student could target if no mnemonic is needed or if a focus would help.",
                        "items must be an array.",
                        "If needsMnemonic is true, return 2 to 4 items.",
                        "Each item must have: mnemonic, concept, breakdown, whyItWorks.",
                        "If needsMnemonic is false, return an empty items array."
                    ].join(" ")
                },
                {
                    role: "user",
                    content: [
                        `Subject: ${match.subject.name}`,
                        `Unit: ${match.unit.name}`,
                        `Student Interests: ${userContext.interests_str}`,
                        `Student Grade/Level: ${userContext.grade}`,
                        `Student focus request: ${focus || "None provided"}`,
                        "",
                        "Create high-quality study mnemonics tailored to this student using only the extracted study material below.",
                        "Only choose concepts that are central and genuinely worth memorizing.",
                        "Do not invent mnemonics for random loose facts.",
                        "When the source contains a list of types, categories, stages, sources, rules, trends, or named groups, you should usually create a mnemonic.",
                        "If the student focus request points to a real list, sequence, grouped idea, or storyline in the source text, prioritize that.",
                        "If the focus says something like 'types of chemical reactions', the mnemonic should target the actual reaction names from the source text, such as combination, decomposition, displacement, or double displacement if those are present.",
                        "Do not switch to some other nearby list unless the requested concept truly is missing from the source text.",
                        "Where possible, relate the mnemonic or examples to the student's interests (" + userContext.interests_str + ").",
                        requireFocusedMnemonic
                            ? "The focus request should be treated as the top priority. If the exact wording is imperfect, infer the closest supported concept from the source text and build the mnemonic around that."
                            : "If the focus request is too vague or unsupported by the source, say that clearly in the JSON reason or suggestion.",
                        "The mnemonic should sound polished and useful for a student, not random.",
                        "Try to make the mnemonic fun, catchy, and natural, similar in spirit to classroom memory tricks.",
                        "breakdown should clearly explain what each word or letter maps to from the source material.",
                        "whyItWorks should be one short sentence explaining why it is memorable.",
                        "",
                        "Extracted study material:",
                        mnemonicSource
                    ].join("\n")
                }
            ]
        })
    });

    const data = await response.json();
    if (!response.ok) {
        const message = data && data.error && data.error.message ? data.error.message : "Groq request failed.";
        throw new Error(message);
    }

    const reply = data && data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content
        : "";

    return sanitizeMnemonicResult(extractJsonObject(reply));
}

async function generateMnemonicData(match, focus) {
    const normalizedFocus = String(focus || "").trim();

    const initialResult = await requestMnemonicData(match, focus, false);

    if (initialResult.needsMnemonic || !normalizedFocus) {
        return initialResult;
    }

    const fallbackResult = await requestMnemonicData(match, normalizedFocus, true);
    return fallbackResult.items.length ? fallbackResult : initialResult;
}

function sanitizePodcastResult(rawResult) {
    if (!rawResult || typeof rawResult !== "object" || Array.isArray(rawResult)) {
        throw new Error("Podcast generator returned an invalid format.");
    }

    const title = typeof rawResult.title === "string" ? rawResult.title.trim() : "";
    const description = typeof rawResult.description === "string" ? rawResult.description.trim() : "";
    const script = typeof rawResult.script === "string" ? rawResult.script.trim() : "";
    const segments = Array.isArray(rawResult.segments)
        ? rawResult.segments.map((segment) => {
            const heading = segment && typeof segment.heading === "string" ? segment.heading.trim() : "";
            const summary = segment && typeof segment.summary === "string" ? segment.summary.trim() : "";
            return heading && summary ? { heading, summary } : null;
        }).filter(Boolean).slice(0, 6)
        : [];

    if (!title || !description || !script || segments.length < 2) {
        throw new Error("Podcast generator returned an incomplete result.");
    }

    return { title, description, script, segments };
}

function sanitizeAssignmentResult(rawResult, maxScore) {
    if (!rawResult || typeof rawResult !== "object" || Array.isArray(rawResult)) {
        throw new Error("Assignment grader returned an invalid format.");
    }

    const predictedScore = Math.max(0, Math.min(
        Number.isFinite(Number(rawResult.predictedScore)) ? Number(rawResult.predictedScore) : 0,
        maxScore
    ));
    const summary = typeof rawResult.summary === "string" ? rawResult.summary.trim() : "";
    const strengths = Array.isArray(rawResult.strengths)
        ? rawResult.strengths.map((item) => String(item || "").trim()).filter(Boolean).slice(0, 6)
        : [];
    const improvements = Array.isArray(rawResult.improvements)
        ? rawResult.improvements.map((item) => String(item || "").trim()).filter(Boolean).slice(0, 8)
        : [];
    const breakdown = Array.isArray(rawResult.breakdown)
        ? rawResult.breakdown.map((entry) => {
            const criterion = entry && typeof entry.criterion === "string" ? entry.criterion.trim() : "";
            const score = Number.isFinite(Number(entry && entry.score)) ? Number(entry.score) : 0;
            const note = entry && typeof entry.note === "string" ? entry.note.trim() : "";
            if (!criterion || !note) return null;
            return {
                criterion,
                score: Math.max(0, score),
                note
            };
        }).filter(Boolean).slice(0, 8)
        : [];

    if (!summary || !strengths.length || !improvements.length || !breakdown.length) {
        throw new Error("Assignment grader returned an incomplete result.");
    }

    return {
        predictedScore: Math.round(predictedScore * 10) / 10,
        summary,
        strengths,
        improvements,
        breakdown
    };
}

async function gradeAssignmentData(assignmentText, rubricText, maxScore) {
    if (!GROQ_API_KEY) {
        throw new Error("Groq API key is missing in the code.");
    }

    const userContext = getUserContextForLLM();

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${GROQ_API_KEY}`
        },
        body: JSON.stringify({
            model: DEFAULT_GROQ_MODEL,
            temperature: 0.2,
            messages: [
                {
                    role: "system",
                    content: [
                        "You are an assignment grader for students.",
                        "Evaluate the assignment only against the provided rubric and assignment text.",
                        "Do not invent missing rubric criteria.",
                        "Be constructive, specific, and fair.",
                        "PERSONALIZATION: The student's interests are: " + userContext.interests_str + ". The student is in: " + userContext.grade + ".",
                        "In your feedback, acknowledge areas where the assignment relates to the student's interests, if applicable.",
                        "Return only valid JSON.",
                        "Return one object with keys: predictedScore, summary, strengths, improvements, breakdown.",
                        "predictedScore must be a number between 0 and the provided max score.",
                        "strengths must be an array of short actionable positives.",
                        "improvements must be an array of short actionable fixes.",
                        "breakdown must be an array of objects with criterion, score, and note."
                    ].join(" ")
                },
                {
                    role: "user",
                    content: [
                        `Maximum score: ${maxScore}`,
                        `Student Interests: ${userContext.interests_str}`,
                        `Student Grade/Level: ${userContext.grade}`,
                        "",
                        "Rubric:",
                        rubricText,
                        "",
                        "Assignment submission:",
                        assignmentText,
                        "",
                        "Estimate the grade, explain why, highlight strengths, and tell the student exactly what to improve."
                    ].join("\n")
                }
            ]
        })
    });

    const data = await response.json();
    if (!response.ok) {
        const message = data && data.error && data.error.message ? data.error.message : "Groq request failed.";
        throw new Error(message);
    }

    const reply = data && data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content
        : "";

    return sanitizeAssignmentResult(extractJsonObject(reply), maxScore);
}

async function generatePodcastData(match, style) {
    const sourceText = (match.unit.notes || "").trim();
    if (!sourceText) {
        throw new Error("Import a PDF, DOCX, or TXT for this unit before generating a podcast.");
    }

    if (!GROQ_API_KEY) {
        throw new Error("Groq API key is missing in the code.");
    }

    const userContext = getUserContextForLLM();

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${GROQ_API_KEY}`
        },
        body: JSON.stringify({
            model: DEFAULT_GROQ_MODEL,
            temperature: 0.35,
            messages: [
                {
                    role: "system",
                    content: [
                        "You create short study podcast episodes for students.",
                        "Use only the provided extracted study material.",
                        "Do not use outside knowledge or unsupported facts.",
                        "PERSONALIZATION: The student's interests are: " + userContext.interests_str + ". The student is in: " + userContext.grade + ".",
                        "When creating the podcast script and examples, try to relate them to the student's interests where naturally possible from the material.",
                        "Return only valid JSON.",
                        "Return one object with keys: title, description, segments, script.",
                        "segments must be an array of 3 to 5 objects with heading and summary.",
                        "script must be a polished spoken-style study recap around 250 to 450 words.",
                        "Keep it engaging but accurate to the source text."
                    ].join(" ")
                },
                {
                    role: "user",
                    content: [
                        `Subject: ${match.subject.name}`,
                        `Unit: ${match.unit.name}`,
                        `Student Interests: ${userContext.interests_str}`,
                        `Student Grade/Level: ${userContext.grade}`,
                        `Podcast style: ${style}`,
                        "",
                        "Create a personalized study podcast episode using only the extracted study material below.",
                        "Tailor it to the student's interests and grade level where appropriate.",
                        "The script should sound like a tutor-host explaining the topic clearly.",
                        "Do not add facts that are not in the source text.",
                        "",
                        "Extracted study material:",
                        sourceText
                    ].join("\n")
                }
            ]
        })
    });

    const data = await response.json();
    if (!response.ok) {
        const message = data && data.error && data.error.message ? data.error.message : "Groq request failed.";
        throw new Error(message);
    }

    const reply = data && data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content
        : "";

    return sanitizePodcastResult(extractJsonObject(reply));
}

