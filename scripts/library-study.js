function formatDate(value) {
    if (!value) return "just now";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "just now";
    return date.toLocaleString();
}

function buildUnitMeta(unit) {
    const sourceLabel = unit.sourceFileName ? `Source: ${unit.sourceFileName}` : "No document imported yet";
    return `${sourceLabel} • Last updated ${formatDate(unit.updatedAt)} • ${(unit.notes || "").trim().length} characters`;
}

function setNotesEditorState(match) {
    const placeholder = document.getElementById("notesEditorPlaceholder");
    const panel = document.getElementById("notesEditorPanel");
    const title = document.getElementById("notesEditorTitle");
    const meta = document.getElementById("notesEditorMeta");
    const notesInput = document.getElementById("unitNotesInput");
    const fileInput = document.getElementById("unitFileInput");

    if (!match) {
        activeUnitRef = null;
        title.textContent = "Select a unit";
        meta.textContent = "Open a unit from the library to import study material and extract readable text.";
        placeholder.style.display = "block";
        panel.style.display = "none";
        if (notesInput) notesInput.value = "";
        if (fileInput) fileInput.value = "";
        return;
    }

    activeUnitRef = { subjectId: match.subject.id, unitId: match.unit.id };
    title.textContent = `${match.subject.name} • ${match.unit.name}`;
    meta.textContent = buildUnitMeta(match.unit);
    notesInput.value = match.unit.notes || "";
    if (fileInput) fileInput.value = "";
    placeholder.style.display = "none";
    panel.style.display = "block";
}

function renderLibrary() {
    const container = document.getElementById("subjectsContainer");
    const emptyState = document.getElementById("libraryEmptyState");

    if (!container || !emptyState) return;

    emptyState.style.display = appState.subjects.length ? "none" : "block";

    container.innerHTML = appState.subjects.map((subject) => `
        <div class="subject-card">
            <div class="subject-header-row">
                <button class="subject-header subject-toggle-btn" type="button" onclick="toggleSubject('${subject.id}')">
                    <div class="subject-title">
                        <span class="subject-emoji">${escapeHtml(subject.emoji || DEFAULT_EMOJI)}</span>
                        ${escapeHtml(subject.name)}
                    </div>
                    <span class="chevron ${subject.expanded ? "open" : ""}">▼</span>
                </button>
                <button class="icon-action danger" type="button" onclick="deleteSubject('${subject.id}')">Delete</button>
            </div>
            <div class="units-list ${subject.expanded ? "show" : ""}">
                ${subject.units.length ? subject.units.map((unit) => `
                    <div class="unit-item">
                        <div>
                            <div class="unit-name">${escapeHtml(unit.name)}</div>
                            <div class="unit-meta">${unit.sourceFileName ? escapeHtml(unit.sourceFileName) : (unit.notes.trim() ? `${unit.notes.trim().length} chars extracted` : "No document imported yet")}</div>
                        </div>
                        <button class="upload-btn" type="button" onclick="openUnit('${subject.id}', '${unit.id}')">Open Notes</button>
                    </div>
                `).join("") : `<div class="unit-empty">No units yet. Add one below.</div>`}
                <div class="unit-create-row">
                    <input class="form-control" id="unit-input-${subject.id}" type="text" placeholder="Add a new unit for ${escapeHtml(subject.name)}">
                    <button class="btn" type="button" onclick="addUnit('${subject.id}')">Add Unit</button>
                </div>
            </div>
        </div>
    `).join("");

    updateUserInterface();
}

function addSubject() {
    const nameInput = document.getElementById("newSubjectName");
    const emojiInput = document.getElementById("newSubjectEmoji");
    const name = nameInput.value.trim();
    const emoji = emojiInput.value.trim() || DEFAULT_EMOJI;

    if (!name) {
        alert("Enter a subject name first.");
        nameInput.focus();
        return;
    }

    appState.subjects.unshift({
        id: createId("subject"),
        name,
        emoji,
        expanded: true,
        units: []
    });

    nameInput.value = "";
    emojiInput.value = "";
    saveAppState();
    renderLibrary();
    renderStudySubjects();
    renderQuizSubjectOptions();
    renderMindMapSubjectOptions();
    renderTeachBackSubjectOptions();
    renderMnemonicSubjectOptions();
    renderPodcastSubjectOptions();
    renderFlashcardSubjectOptions();
    recordActivity({
        type: "subject",
        title: `Added subject: ${name}`,
        detail: "Created a new subject in Library",
        badge: emoji
    });
}

function addUnit(subjectId) {
    const subject = findSubject(subjectId);
    const input = document.getElementById(`unit-input-${subjectId}`);
    if (!subject || !input) return;

    const name = input.value.trim();
    if (!name) {
        input.focus();
        return;
    }

    const now = new Date().toISOString();
    subject.units.unshift({
        id: createId("unit"),
        name,
        notes: "",
        sourceFileName: "",
        sourceFileType: "",
        createdAt: now,
        updatedAt: now
    });
    subject.expanded = true;

    input.value = "";
    saveAppState();
    renderLibrary();
    renderStudySubjects();
    renderQuizSubjectOptions();
    renderMindMapSubjectOptions();
    renderTeachBackSubjectOptions();
    renderMnemonicSubjectOptions();
    renderPodcastSubjectOptions();
    renderFlashcardSubjectOptions();
    recordActivity({
        type: "unit",
        title: `Added unit: ${name}`,
        detail: `${subject.name} • New unit created`,
        badge: "Unit"
    });
}

function toggleSubject(subjectId) {
    const subject = findSubject(subjectId);
    if (!subject) return;

    subject.expanded = !subject.expanded;
    saveAppState();
    renderLibrary();
}

function openUnit(subjectId, unitId) {
    const subject = findSubject(subjectId);
    if (!subject) return;

    const unit = subject.units.find((entry) => entry.id === unitId);
    if (!unit) return;

    appState.lastOpenedUnitId = unitId;
    saveAppState();
    renderLibrary();
    setNotesEditorState({ subject, unit });
}

function saveActiveUnitNotes() {
    if (!activeUnitRef) return;

    const match = findUnit(activeUnitRef.unitId);
    const notesInput = document.getElementById("unitNotesInput");
    if (!match || !notesInput) return;

    match.unit.notes = notesInput.value;
    match.unit.updatedAt = new Date().toISOString();
    saveAppState();
    renderLibrary();
    renderStudySubjects();
    renderQuizSubjectOptions();
    renderMindMapSubjectOptions();
    renderTeachBackSubjectOptions();
    renderMnemonicSubjectOptions();
    renderPodcastSubjectOptions();
    renderFlashcardSubjectOptions();
    setNotesEditorState(match);
}

function clearActiveUnitNotes() {
    if (!activeUnitRef) return;

    const match = findUnit(activeUnitRef.unitId);
    if (!match) return;

    match.unit.notes = "";
    match.unit.sourceFileName = "";
    match.unit.sourceFileType = "";
    match.unit.updatedAt = new Date().toISOString();
    saveAppState();
    renderLibrary();
    renderStudySubjects();
    renderQuizSubjectOptions();
    renderMindMapSubjectOptions();
    renderTeachBackSubjectOptions();
    renderMnemonicSubjectOptions();
    renderPodcastSubjectOptions();
    renderFlashcardSubjectOptions();
    setNotesEditorState(match);
}

function deleteActiveUnit() {
    if (!activeUnitRef) return;

    const subject = findSubject(activeUnitRef.subjectId);
    if (!subject) return;

    if (appState.studyActiveUnitId === activeUnitRef.unitId) {
        appState.studyActiveUnitId = null;
        activeStudyUnitId = null;
    }

    subject.units = subject.units.filter((unit) => unit.id !== activeUnitRef.unitId);
    appState.lastOpenedUnitId = null;
    saveAppState();
    renderLibrary();
    renderStudySubjects();
    renderQuizSubjectOptions();
    renderMindMapSubjectOptions();
    renderTeachBackSubjectOptions();
    renderMnemonicSubjectOptions();
    renderPodcastSubjectOptions();
    renderFlashcardSubjectOptions();
    setNotesEditorState(null);
    resetStudyHeader();
}

function deleteSubject(subjectId) {
    const target = findSubject(subjectId);
    if (!target) return;

    const removedUnitIds = new Set(target.units.map((unit) => unit.id));
    const wasActiveEditor = activeUnitRef && activeUnitRef.subjectId === subjectId;
    const wasActiveStudy = activeStudyUnitId && removedUnitIds.has(activeStudyUnitId);

    appState.subjects = appState.subjects.filter((subject) => subject.id !== subjectId);
    if (wasActiveEditor) {
        appState.lastOpenedUnitId = null;
        setNotesEditorState(null);
    }
    if (wasActiveStudy) {
        appState.studyActiveUnitId = null;
        activeStudyUnitId = null;
        resetStudyHeader();
    }

    saveAppState();
    renderLibrary();
    renderStudySubjects();
    renderQuizSubjectOptions();
    renderMindMapSubjectOptions();
    renderTeachBackSubjectOptions();
    renderMnemonicSubjectOptions();
    renderPodcastSubjectOptions();
    renderFlashcardSubjectOptions();
}

function getExtension(fileName) {
    return fileName.includes(".") ? fileName.split(".").pop().toLowerCase() : "";
}

function normalizeExtractedText(text) {
    const cleaned = String(text || "")
        .replace(/\r/g, "")
        .replace(/[ \t]+\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();

    if (!cleaned) {
        throw new Error("No readable text was found in this file.");
    }

    return cleaned;
}

async function extractPlainText(file) {
    const text = await file.text();
    return normalizeExtractedText(text);
}

async function extractDocxText(file) {
    if (!window.mammoth) {
        throw new Error("DOCX reader failed to load.");
    }

    const arrayBuffer = await file.arrayBuffer();
    const result = await window.mammoth.extractRawText({ arrayBuffer });
    return normalizeExtractedText(result.value);
}

async function extractPdfText(file) {
    if (!window.pdfjsLib) {
        throw new Error("PDF reader failed to load.");
    }

    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const pages = [];

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        const pageText = content.items.map((item) => ("str" in item ? item.str : "")).join(" ");
        pages.push(pageText);
    }

    return normalizeExtractedText(pages.join("\n\n"));
}

async function extractTextFromFile(file) {
    const extension = getExtension(file.name);

    if (extension === "pdf") {
        return extractPdfText(file);
    }

    if (extension === "docx") {
        return extractDocxText(file);
    }

    if (["txt", "md", "text", "json"].includes(extension)) {
        return extractPlainText(file);
    }

    if (extension === "doc") {
        throw new Error("Legacy .doc is not supported in-browser yet. Please use PDF, DOCX, or TXT.");
    }

    throw new Error("Unsupported file type. Please upload PDF, DOCX, or TXT.");
}

async function handleUnitFileImport(event) {
    const file = event.target.files && event.target.files[0];
    if (!file || !activeUnitRef) return;

    const match = findUnit(activeUnitRef.unitId);
    const notesInput = document.getElementById("unitNotesInput");
    const meta = document.getElementById("notesEditorMeta");
    if (!match || !notesInput || !meta) return;

    meta.textContent = `Importing ${file.name} and extracting text...`;

    try {
        const extractedText = await extractTextFromFile(file);
        notesInput.value = extractedText;
        match.unit.notes = extractedText;
        match.unit.sourceFileName = file.name;
        match.unit.sourceFileType = file.type || getExtension(file.name);
        match.unit.updatedAt = new Date().toISOString();
        saveAppState();
        renderLibrary();
        renderStudySubjects();
        renderQuizSubjectOptions();
        renderMindMapSubjectOptions();
        renderTeachBackSubjectOptions();
        renderMnemonicSubjectOptions();
        renderPodcastSubjectOptions();
        renderFlashcardSubjectOptions();
        setNotesEditorState(match);
        recordActivity({
            type: "import",
            title: `Imported material for ${match.unit.name}`,
            detail: `${match.subject.name} • ${file.name}`,
            badge: "PDF/TXT"
        });
    } catch (error) {
        meta.textContent = `Could not read ${file.name}. ${error.message}`;
    } finally {
        event.target.value = "";
    }
}

async function handleAssignmentFileUpload(event) {
    const file = event.target.files && event.target.files[0];
    const assignmentText = document.getElementById("assignmentText");
    const meta = document.getElementById("assignmentFileMeta");
    if (!file || !assignmentText || !meta) return;

    meta.textContent = `Importing ${file.name} and extracting text...`;

    try {
        const extractedText = await extractTextFromFile(file);
        assignmentText.value = extractedText;
        meta.textContent = `${file.name} loaded successfully. ${extractedText.length} characters are ready for grading.`;
    } catch (error) {
        meta.textContent = `Could not read ${file.name}. ${error.message}`;
    } finally {
        event.target.value = "";
    }
}

function restoreLastOpenedUnit() {
    if (!appState.lastOpenedUnitId) return;

    const match = findUnit(appState.lastOpenedUnitId);
    if (!match) return;

    match.subject.expanded = true;
    setNotesEditorState(match);
}

function initializeLibrary() {
    renderLibrary();
    renderQuizSubjectOptions();
    renderMindMapSubjectOptions();
    renderTeachBackSubjectOptions();
    renderMnemonicSubjectOptions();
    renderPodcastSubjectOptions();
    renderFlashcardSubjectOptions();
    restoreLastOpenedUnit();

    const fileInput = document.getElementById("unitFileInput");
    if (fileInput && !libraryInitialized) {
        fileInput.addEventListener("change", handleUnitFileImport);
        libraryInitialized = true;
    }
}

function resetStudyHeader() {
    document.getElementById("chatSubject").textContent = "Select a unit from your library";
    document.getElementById("chatSubjectMeta").textContent = "Extracted document text will be sent as study context.";
}

function restoreStudyUnit() {
    if (!appState.studyActiveUnitId) return;
    const match = findUnit(appState.studyActiveUnitId);
    if (!match) return;
    activeStudyUnitId = match.unit.id;
    selectStudyUnit(match.unit.id);
}

function renderStudySubjects() {
    const container = document.getElementById("studySubjectList");
    if (!container) return;

    if (!document.getElementById("studySubject")) {
        container.innerHTML = `
            <div class="study-selector-panel">
                <div class="form-group study-form-group">
                    <label class="form-label" for="studySubject">Subject</label>
                    <select class="form-control" id="studySubject" onchange="updateStudyUnits()">
                        <option value="">Select a subject</option>
                    </select>
                </div>
                <div class="form-group study-form-group">
                    <label class="form-label" for="studyUnit">Unit</label>
                    <select class="form-control" id="studyUnit" onchange="handleStudyUnitChange()">
                        <option value="">Select a unit</option>
                    </select>
                </div>
                <div id="studySelectorMeta" class="study-selector-meta">Choose a subject, then narrow down to the exact unit you want to study from.</div>
            </div>
        `;
    }

    const subjectSelect = document.getElementById("studySubject");
    const unitSelect = document.getElementById("studyUnit");
    const meta = document.getElementById("studySelectorMeta");
    if (!subjectSelect || !unitSelect || !meta) return;

    const subjects = appState.subjects.filter((subject) => Array.isArray(subject.units) && subject.units.length > 0);

    if (!subjects.length) {
        subjectSelect.innerHTML = `<option value="">Add a subject in Library first</option>`;
        unitSelect.innerHTML = `<option value="">Add a unit first</option>`;
        meta.textContent = "No study units are ready yet. Add a subject, add a unit, then import notes from the Library.";
        resetStudyHeader();
        return;
    }

    const activeMatch = activeStudyUnitId ? findUnit(activeStudyUnitId) : null;
    const previousSubjectId = subjectSelect.value;
    const preferredSubjectId = activeMatch?.subject?.id || previousSubjectId;

    subjectSelect.innerHTML = "";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Select a subject";
    subjectSelect.appendChild(placeholder);

    subjects.forEach((subject) => {
        const option = document.createElement("option");
        option.value = subject.id;
        option.textContent = `${subject.emoji || DEFAULT_EMOJI} ${subject.name}`;
        subjectSelect.appendChild(option);
    });

    if (subjects.some((subject) => subject.id === preferredSubjectId)) {
        subjectSelect.value = preferredSubjectId;
    }

    updateStudyUnits(activeMatch?.unit?.id || "");
}

function updateStudyUnits(preferredUnitId = "") {
    const subjectSelect = document.getElementById("studySubject");
    const unitSelect = document.getElementById("studyUnit");
    const meta = document.getElementById("studySelectorMeta");
    if (!subjectSelect || !unitSelect || !meta) return;

    const subject = findSubject(subjectSelect.value);
    const previousUnitId = unitSelect.value;

    unitSelect.innerHTML = "";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = subject ? "Select a unit" : "Select a subject first";
    unitSelect.appendChild(placeholder);

    if (!subject) {
        activeStudyUnitId = null;
        meta.textContent = "Choose a subject, then narrow down to the exact unit you want to study from.";
        resetStudyHeader();
        return;
    }

    subject.units.forEach((unit) => {
        const option = document.createElement("option");
        option.value = unit.id;
        option.textContent = unit.name;
        unitSelect.appendChild(option);
    });

    const resolvedUnitId = [preferredUnitId, activeStudyUnitId, previousUnitId]
        .find((unitId) => subject.units.some((unit) => unit.id === unitId)) || "";

    if (resolvedUnitId) {
        unitSelect.value = resolvedUnitId;
        selectStudyUnit(resolvedUnitId, false);
    } else {
        activeStudyUnitId = null;
        meta.textContent = `${subject.name} has ${subject.units.length} ${subject.units.length === 1 ? "unit" : "units"}. Pick one to start a focused study chat.`;
        resetStudyHeader();
    }
}

function handleStudyUnitChange() {
    const unitId = document.getElementById("studyUnit")?.value || "";
    const meta = document.getElementById("studySelectorMeta");

    if (!unitId) {
        activeStudyUnitId = null;
        if (meta) {
            const subject = findSubject(document.getElementById("studySubject")?.value || "");
            meta.textContent = subject
                ? `${subject.name} has ${subject.units.length} ${subject.units.length === 1 ? "unit" : "units"}. Pick one to start a focused study chat.`
                : "Choose a subject, then narrow down to the exact unit you want to study from.";
        }
        resetStudyHeader();
        return;
    }

    selectStudyUnit(unitId);
}

function selectStudyUnit(unitId, shouldPersist = true) {
    const match = findUnit(unitId);
    if (!match) return;

    activeStudyUnitId = unitId;
    const subjectSelect = document.getElementById("studySubject");
    const unitSelect = document.getElementById("studyUnit");
    const selectorMeta = document.getElementById("studySelectorMeta");

    if (subjectSelect) {
        subjectSelect.value = match.subject.id;
    }
    if (unitSelect) {
        unitSelect.value = unitId;
    }
    if (selectorMeta) {
        selectorMeta.textContent = `${match.subject.name} selected. Answers will stay grounded in ${match.unit.name}.`;
    }

    if (shouldPersist) {
        appState.studyActiveUnitId = unitId;
        saveAppState();
        renderStudySubjects();
    }

    document.getElementById("chatSubject").textContent = `${match.subject.name} - ${match.unit.name}`;
    document.getElementById("chatSubjectMeta").textContent = match.unit.notes.trim()
        ? `${match.unit.notes.trim().length} characters of extracted document text available as study context.`
        : "This unit has no extracted document text yet. Import a PDF, DOCX, or TXT in Library first.";
}

function appendChatMessage(role, message) {
    const chatMessages = document.getElementById("chatMessages");
    if (!chatMessages) return;

    const safeMessage = escapeHtml(message).replace(/\n/g, "<br>");
    chatMessages.innerHTML += role === "user" ? `
        <div class="message user">
            <div class="message-bubble">${safeMessage}</div>
            <div class="message-avatar">A</div>
        </div>
    ` : `
        <div class="message bot">
            <div class="message-avatar">T</div>
            <div class="message-bubble">${safeMessage}</div>
        </div>
    `;

    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function setChatLoadingState(isLoading) {
    const button = document.getElementById("chatSendBtn");
    const input = document.getElementById("chatInput");
    if (button) {
        button.disabled = isLoading;
        button.textContent = isLoading ? "Thinking..." : "Send";
    }
    if (input) {
        input.disabled = isLoading;
    }
}

async function sendMessage() {
    const input = document.getElementById("chatInput");
    const msg = input.value.trim();
    if (!msg) return;

    if (!GROQ_API_KEY) {
        alert("Groq API key is missing in the code.");
        return;
    }

    if (!activeStudyUnitId) {
        alert("Select a unit from your library first.");
        return;
    }

    const match = findUnit(activeStudyUnitId);
    if (!match) {
        alert("That unit could not be found. Try selecting it again.");
        return;
    }

    appendChatMessage("user", msg);
    input.value = "";
    setChatLoadingState(true);

    try {
        const systemPrompt = [
            "You are Teachio, a patient study tutor for school students.",
            `Current subject: ${match.subject.name}.`,
            `Current unit: ${match.unit.name}.`,
            "Use the extracted document text as the primary source of truth.",
            "If the source text is incomplete, say so clearly and then give the best helpful explanation you can.",
            "Keep answers concise, clear, and easy to study from.",
            "When useful, use bullets, examples, or short step-by-step explanations."
        ].join(" ");

        const userPrompt = [
            `Student question: ${msg}`,
            "",
            "Extracted source text:",
            match.unit.notes && match.unit.notes.trim() ? match.unit.notes : "No source text has been imported for this unit yet."
        ].join("\n");

        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${GROQ_API_KEY}`
            },
            body: JSON.stringify({
                model: DEFAULT_GROQ_MODEL,
                messages: [
                    { role: "system", content: systemPrompt },
                    { role: "user", content: userPrompt }
                ],
                temperature: 0.4
            })
        });

        const data = await response.json();
        if (!response.ok) {
            const message = data && data.error && data.error.message ? data.error.message : "Groq request failed.";
            throw new Error(message);
        }

        const reply = data && data.choices && data.choices[0] && data.choices[0].message
            ? data.choices[0].message.content
            : "I didn't get a usable response from Groq.";

        appendChatMessage("bot", reply);
        appState.studyMinutes += 5;
        saveAppState();
        recordActivity({
            type: "study",
            title: `Study session: ${match.unit.name}`,
            detail: `${match.subject.name} • Asked Teachio a question`,
            badge: "+5m"
        });
    } catch (error) {
        appendChatMessage("bot", `I couldn't reach Groq right now. ${error.message}`);
    } finally {
        setChatLoadingState(false);
    }
}

