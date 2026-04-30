function updateMindMapMeta() {
    const subjectId = document.getElementById("mmSubject")?.value || "";
    const unitId = document.getElementById("mmUnit")?.value || "";
    const meta = document.getElementById("mindMapMeta");
    const preview = document.getElementById("mmPreview");
    if (!meta) return;

    mindMapState = {
        data: null,
        focusBranchId: "all",
        expandedBranchIds: []
    };
    if (preview) {
        preview.style.display = "none";
    }

    if (!subjectId) {
        meta.textContent = "Choose a subject and unit from your library. Mind maps only use extracted PDF, DOCX, or text content.";
        return;
    }

    if (!unitId) {
        meta.textContent = "Choose a unit to generate a mind map from that unit's uploaded material.";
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

function renderMindMapSubjectOptions() {
    const subjectSelect = document.getElementById("mmSubject");
    if (!subjectSelect) return;

    const subjects = getMindMapSubjectOptions();
    const previousValue = subjectSelect.value;
    subjectSelect.innerHTML = "";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = subjects.length ? "Select a subject" : "Add a subject and unit in Library first";
    subjectSelect.appendChild(placeholder);

    subjects.forEach((subject) => {
        const option = document.createElement("option");
        option.value = subject.id;
        option.textContent = subject.name;
        subjectSelect.appendChild(option);
    });

    if (subjects.some((subject) => subject.id === previousValue)) {
        subjectSelect.value = previousValue;
    }

    updateMindMapUnits();
}

function updateMindMapUnits() {
    const subject = findMindMapSubjectById(document.getElementById("mmSubject")?.value || "");
    const unitSelect = document.getElementById("mmUnit");
    if (!unitSelect) return;

    unitSelect.innerHTML = "";
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = subject ? "Select a unit" : "Select a subject first";
    unitSelect.appendChild(placeholder);

    if (subject) {
        subject.units.forEach((unit) => {
            const option = document.createElement("option");
            option.value = unit.id;
            option.textContent = unit.name;
            unitSelect.appendChild(option);
        });
    }

    updateMindMapMeta();
}

function setMindMapLoadingState(isLoading) {
    const setup = document.querySelector(".mindmap-setup .btn");
    if (setup) {
        setup.disabled = isLoading;
        setup.textContent = isLoading ? "Generating..." : "🧠 Generate Mind Map";
    }
}

function isMindMapBranchExpanded(branchId) {
    return mindMapState.expandedBranchIds.includes(branchId);
}

function setMindMapFocus(branchId) {
    mindMapState.focusBranchId = branchId;
    renderMindMapCanvas();
}

function toggleMindMapBranch(branchId) {
    if (isMindMapBranchExpanded(branchId)) {
        mindMapState.expandedBranchIds = mindMapState.expandedBranchIds.filter((id) => id !== branchId);
    } else {
        mindMapState.expandedBranchIds = [...mindMapState.expandedBranchIds, branchId];
    }

    renderMindMapCanvas();
}

function buildMindMapBranchMarkup(branch) {
    const expanded = isMindMapBranchExpanded(branch.id);
    return `
        <section class="mindmap-branch ${expanded ? "expanded" : ""}">
            <div class="mindmap-branch-connector" aria-hidden="true"></div>
            <button class="mindmap-branch-toggle" type="button" onclick="toggleMindMapBranch('${branch.id}')">
                <div>
                    <div class="mindmap-branch-title">${escapeHtml(branch.label)}</div>
                    ${branch.mnemonic ? `<div class="mindmap-branch-mnemonic">${escapeHtml(branch.mnemonic)}</div>` : `<div class="mindmap-branch-note">${escapeHtml(branch.mnemonicHint || "No mnemonic needed here.")}</div>`}
                </div>
                <span class="mindmap-branch-chevron">${expanded ? "-" : "+"}</span>
            </button>
            ${expanded ? `
                <div class="mindmap-leaf-list">
                    ${branch.details.map((detail) => `
                        <div class="mindmap-leaf-card">
                            <div class="mindmap-leaf-title">${escapeHtml(detail.label)}</div>
                            <div class="mindmap-leaf-summary">${escapeHtml(detail.summary)}</div>
                        </div>
                    `).join("")}
                    ${branch.mnemonic ? `<div class="mindmap-mnemonic-inline"><strong>Embedded mnemonic:</strong> ${escapeHtml(branch.mnemonic)}${branch.mnemonicHint ? `<br>${escapeHtml(branch.mnemonicHint)}` : ""}</div>` : ""}
                </div>
            ` : ""}
        </section>
    `;
}

function renderMindMapCanvas() {
    const canvas = document.getElementById("mmCanvas");
    if (!canvas || !mindMapState.data) return;

    const { title, overview, branches } = mindMapState.data;
    const visibleBranches = mindMapState.focusBranchId === "all"
        ? branches
        : branches.filter((branch) => branch.id === mindMapState.focusBranchId);

    canvas.innerHTML = `
        <div class="mindmap-diagram">
            <div class="mindmap-root">${escapeHtml(title)}</div>
            <div class="mindmap-spine" aria-hidden="true"></div>
        </div>
        <p class="mindmap-overview">${escapeHtml(overview)}</p>
        <div class="mindmap-focus-row">
            <button class="mindmap-focus-chip ${mindMapState.focusBranchId === "all" ? "active" : ""}" type="button" onclick="setMindMapFocus('all')">All Branches</button>
            ${branches.map((branch) => `
                <button class="mindmap-focus-chip ${mindMapState.focusBranchId === branch.id ? "active" : ""}" type="button" onclick="setMindMapFocus('${branch.id}')">${escapeHtml(branch.label)}</button>
            `).join("")}
        </div>
        <div class="mindmap-branches">
            ${visibleBranches.map((branch) => buildMindMapBranchMarkup(branch)).join("")}
        </div>
    `;
}

function renderMindMap(data, match) {
    const title = document.getElementById("mmTitle");
    const sourceLabel = document.getElementById("mmSourceLabel");
    const preview = document.getElementById("mmPreview");
    if (!title || !sourceLabel || !preview) return;

    title.textContent = data.title;
    sourceLabel.textContent = `Generated only from ${match.unit.sourceFileName || "your uploaded study material"}.`;
    mindMapState = {
        data,
        focusBranchId: "all",
        expandedBranchIds: data.branches.slice(0, 2).map((branch) => branch.id)
    };
    renderMindMapCanvas();
    preview.style.display = "block";
}

function updateTeachBackMeta() {
    const subjectId = document.getElementById("tbSubject")?.value || "";
    const unitId = document.getElementById("tbTopic")?.value || "";
    const meta = document.getElementById("teachBackMeta");
    const session = document.getElementById("tbSession");
    const completion = document.getElementById("tbCompletion");
    const resetBtn = document.getElementById("tbResetBtn");
    if (!meta) return;

    teachBackState = {
        subjectId: "",
        unitId: "",
        plan: null,
        currentTopicIdx: 0,
        stage: "explanation",
        currentPrompt: "",
        topicHistories: []
    };
    if (session) session.style.display = "none";
    if (completion) completion.style.display = "none";
    if (resetBtn) resetBtn.style.display = "none";

    if (!subjectId) {
        meta.textContent = "Choose a subject and unit from your library. Teach Back only uses extracted PDF, DOCX, or text content.";
        return;
    }

    if (!unitId) {
        meta.textContent = "Choose a unit so your explanation can be checked against that uploaded material.";
        return;
    }

    const match = findUnit(unitId);
    if (!match) {
        meta.textContent = "That unit could not be found. Try reselecting it.";
        return;
    }

    meta.textContent = match.unit.notes.trim()
        ? `Ready to build a guided teach-back path from ${match.unit.notes.trim().length} characters of extracted text in ${match.unit.name}.`
        : `No extracted text found in ${match.unit.name} yet. Import a PDF, DOCX, or TXT in Library first.`;
}

function renderTeachBackSubjectOptions() {
    const subjectSelect = document.getElementById("tbSubject");
    if (!subjectSelect) return;

    const subjects = getTeachBackSubjectOptions();
    const previousValue = subjectSelect.value;
    subjectSelect.innerHTML = "";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = subjects.length ? "Select a subject" : "Add a subject and unit in Library first";
    subjectSelect.appendChild(placeholder);

    subjects.forEach((subject) => {
        const option = document.createElement("option");
        option.value = subject.id;
        option.textContent = subject.name;
        subjectSelect.appendChild(option);
    });

    if (subjects.some((subject) => subject.id === previousValue)) {
        subjectSelect.value = previousValue;
    }

    updateTeachBackUnits();
}

function updateTeachBackUnits() {
    const subject = findTeachBackSubjectById(document.getElementById("tbSubject")?.value || "");
    const unitSelect = document.getElementById("tbTopic");
    if (!unitSelect) return;

    unitSelect.innerHTML = "";
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = subject ? "Select a unit" : "Select a subject first";
    unitSelect.appendChild(placeholder);

    if (subject) {
        subject.units.forEach((unit) => {
            const option = document.createElement("option");
            option.value = unit.id;
            option.textContent = unit.name;
            unitSelect.appendChild(option);
        });
    }

    updateTeachBackMeta();
}

function setTeachBackLoadingState(isLoading) {
    const startButton = document.getElementById("tbStartBtn");
    const submitButton = document.getElementById("tbSubmitBtn");
    const nextButton = document.getElementById("tbNextBtn");
    const skipButton = document.getElementById("tbSkipBtn");
    const understandButton = document.getElementById("tbUnderstandBtn");
    const skipExplainButton = document.getElementById("tbSkipExplainBtn");
    const explanation = document.getElementById("tbExplanation");
    if (startButton) {
        startButton.disabled = isLoading;
        startButton.textContent = isLoading && !teachBackState.plan ? "Building..." : "Generate Teach Back Path";
    }
    if (submitButton) {
        submitButton.disabled = isLoading;
        submitButton.textContent = isLoading ? "Reviewing..." : "Submit Response";
    }
    if (nextButton) {
        nextButton.disabled = isLoading;
    }
    if (skipButton) {
        skipButton.disabled = isLoading;
    }
    if (understandButton) {
        understandButton.disabled = isLoading;
    }
    if (skipExplainButton) {
        skipExplainButton.disabled = isLoading;
    }
    if (explanation) {
        explanation.disabled = isLoading;
    }
}

function revealTeachBackQuestion() {
    if (!teachBackState.plan) {
        alert("Generate a teach back path first.");
        return;
    }

    teachBackState.stage = "question";
    renderTeachBackWorkspace();
}

function getCurrentTeachBackTopic() {
    if (!teachBackState.plan || !Array.isArray(teachBackState.plan.topics)) {
        return null;
    }
    return teachBackState.plan.topics[teachBackState.currentTopicIdx] || null;
}

function getCurrentTeachBackHistory() {
    return teachBackState.topicHistories[teachBackState.currentTopicIdx] || null;
}

function buildTeachBackFeedbackList(title, items, fallbackCopy) {
    return `
        <div class="feedback-message">
            <strong>${escapeHtml(title)}</strong><br>
            ${items.length ? items.map((item) => `• ${escapeHtml(item)}`).join("<br>") : escapeHtml(fallbackCopy)}
        </div>
    `;
}

function renderTeachBackFeedback(result) {
    const feedback = document.getElementById("tbFeedback");
    const summary = document.getElementById("tbSummary");
    const coverage = document.getElementById("tbCoverage");
    const missed = document.getElementById("tbMissed");
    const nextStep = document.getElementById("tbNextStep");
    const feedbackActions = document.getElementById("tbFeedbackActions");
    if (!feedback || !summary || !coverage || !missed || !nextStep || !feedbackActions) return;

    summary.innerHTML = `<strong>${escapeHtml(result.understanding)} understanding</strong><br>${escapeHtml(result.summary)}`;
    coverage.innerHTML = buildTeachBackFeedbackList("What landed well", result.strengths || [], "No strong evidence yet. Try explaining the idea more concretely.");
    missed.innerHTML = buildTeachBackFeedbackList("What still needs tightening", result.gaps || [], "No major gaps were identified from the source text.");
    nextStep.innerHTML = `<strong>${result.readyToAdvance ? "Ready to move on" : "Next prompt"}</strong><br>${escapeHtml(result.readyToAdvance ? result.nextStep : (result.followUpQuestion || result.nextStep))}`;
    feedbackActions.style.display = result.readyToAdvance ? "flex" : "none";

    feedback.style.display = "block";
}

function renderTeachBackTopicStrip() {
    const strip = document.getElementById("tbTopicStrip");
    if (!strip || !teachBackState.plan) return;

    strip.innerHTML = teachBackState.plan.topics.map((topic, index) => {
        const history = teachBackState.topicHistories[index];
        const stateClass = history ? history.status : "pending";
        const isCurrent = index === teachBackState.currentTopicIdx;
        return `
            <div class="teachback-topic-chip ${isCurrent ? "active" : ""} ${stateClass}">
                <span class="teachback-topic-chip-index">${index + 1}</span>
                <span class="teachback-topic-chip-label">${escapeHtml(topic.title)}</span>
            </div>
        `;
    }).join("");
}

function renderTeachBackWorkspace() {
    const session = document.getElementById("tbSession");
    const completion = document.getElementById("tbCompletion");
    const resetBtn = document.getElementById("tbResetBtn");
    const title = document.getElementById("tbSessionTitle");
    const overview = document.getElementById("tbSessionOverview");
    const pill = document.getElementById("tbProgressPill");
    const currentTitle = document.getElementById("tbCurrentTopicTitle");
    const currentExplanation = document.getElementById("tbCurrentTopicExplanation");
    const currentQuestion = document.getElementById("tbCurrentQuestion");
    const response = document.getElementById("tbExplanation");
    const nextBtn = document.getElementById("tbNextBtn");
    const feedback = document.getElementById("tbFeedback");
    const feedbackActions = document.getElementById("tbFeedbackActions");
    const explainPanel = document.getElementById("tbExplainPanel");
    const questionPanel = document.getElementById("tbQuestionPanel");
    if (!session || !completion || !title || !overview || !pill || !currentTitle || !currentExplanation || !currentQuestion || !response || !nextBtn || !feedback || !feedbackActions || !explainPanel || !questionPanel) return;

    if (!teachBackState.plan) {
        session.style.display = "none";
        completion.style.display = "none";
        if (resetBtn) resetBtn.style.display = "none";
        return;
    }

    const topic = getCurrentTeachBackTopic();
    const history = getCurrentTeachBackHistory();
    if (!topic || !history) {
        session.style.display = "none";
        completion.style.display = "block";
        if (resetBtn) resetBtn.style.display = "inline-flex";
        return;
    }

    session.style.display = "block";
    completion.style.display = "none";
    if (resetBtn) resetBtn.style.display = "inline-flex";

    title.textContent = "Teach Back Session";
    overview.textContent = teachBackState.plan.overview;
    pill.textContent = `Topic ${teachBackState.currentTopicIdx + 1} of ${teachBackState.plan.topics.length}`;
    currentTitle.textContent = topic.title;
    currentExplanation.textContent = topic.explanation;
    currentQuestion.textContent = teachBackState.currentPrompt || topic.question;
    response.value = "";
    nextBtn.style.display = history.readyToAdvance ? "inline-flex" : "none";
    explainPanel.style.display = teachBackState.stage === "explanation" ? "block" : "none";
    questionPanel.style.display = teachBackState.stage === "question" ? "block" : "none";

    if (history.lastFeedback) {
        renderTeachBackFeedback(history.lastFeedback);
    } else {
        feedback.style.display = "none";
        feedbackActions.style.display = "none";
    }

    renderTeachBackTopicStrip();
}

function finishTeachBackSession() {
    const session = document.getElementById("tbSession");
    const completion = document.getElementById("tbCompletion");
    const completionCopy = document.getElementById("tbCompletionCopy");
    if (!session || !completion || !completionCopy || !teachBackState.plan) return;

    const completedCount = teachBackState.topicHistories.filter((entry) => entry.status === "completed").length;
    const skippedCount = teachBackState.topicHistories.filter((entry) => entry.status === "skipped").length;

    session.style.display = "none";
    completion.style.display = "block";
    completionCopy.textContent = `You worked through ${completedCount} topic${completedCount === 1 ? "" : "s"} and skipped ${skippedCount} topic${skippedCount === 1 ? "" : "s"} in ${teachBackState.plan.topics.length} planned steps. Reset the session any time to generate a fresh path from this unit.`;
}

function resetTeachBackExperience() {
    const explanation = document.getElementById("tbExplanation");
    const feedback = document.getElementById("tbFeedback");
    if (explanation) {
        explanation.value = "";
    }
    if (feedback) {
        feedback.style.display = "none";
    }
    updateTeachBackMeta();
}

async function startTeachBack() {
    const subjectId = document.getElementById("tbSubject")?.value || "";
    const unitId = document.getElementById("tbTopic")?.value || "";

    if (!subjectId) {
        alert("Select a subject from your library first.");
        return;
    }

    if (!unitId) {
        alert("Select a unit first.");
        return;
    }

    const match = findUnit(unitId);
    if (!match || match.subject.id !== subjectId) {
        alert("That unit could not be found. Try reselecting it.");
        return;
    }

    if (!match.unit.notes.trim()) {
        alert("Import a PDF, DOCX, or TXT for this unit before using Teach Back.");
        return;
    }

    setTeachBackLoadingState(true);

    try {
        const plan = await generateTeachBackPlan(match);
        teachBackState = {
            subjectId: match.subject.id,
            unitId: match.unit.id,
            plan,
            currentTopicIdx: 0,
            stage: "explanation",
            currentPrompt: plan.topics[0].question,
            topicHistories: plan.topics.map((topic, index) => ({
                topicTitle: topic.title,
                status: index === 0 ? "active" : "pending",
                transcript: [
                    { role: "assistant", content: topic.question }
                ],
                lastFeedback: null,
                readyToAdvance: false
            }))
        };
        renderTeachBackWorkspace();
    } catch (error) {
        alert(`Couldn't build the teach back path. ${error.message}`);
    } finally {
        setTeachBackLoadingState(false);
    }
}

async function handleTeachBackSubmission() {
    const responseInput = document.getElementById("tbExplanation");
    const answer = responseInput ? responseInput.value.trim() : "";

    if (!teachBackState.plan) {
        alert("Generate a teach back path first.");
        return;
    }

    if (!answer) {
        alert("Write your explanation first.");
        return;
    }

    const match = findUnit(teachBackState.unitId);
    const topic = getCurrentTeachBackTopic();
    const history = getCurrentTeachBackHistory();
    if (!match || !topic || !history) {
        alert("That teach back topic is no longer available. Please regenerate the session.");
        return;
    }

    history.transcript.push({ role: "user", content: answer });
    setTeachBackLoadingState(true);

    try {
        const result = await evaluateTeachBackTurn(match, topic, history.transcript);
        history.lastFeedback = result;
        history.readyToAdvance = result.readyToAdvance;
        history.status = result.readyToAdvance ? "completed" : "active";
        teachBackState.stage = "question";
        teachBackState.currentPrompt = result.readyToAdvance ? topic.question : (result.followUpQuestion || result.nextStep);

        if (!result.readyToAdvance) {
            history.transcript.push({ role: "assistant", content: teachBackState.currentPrompt });
        }

        renderTeachBackWorkspace();
        responseInput.value = "";
        const feedback = document.getElementById("tbFeedback");
        if (feedback) {
            feedback.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
    } catch (error) {
        history.transcript.pop();
        alert(`Couldn't evaluate your explanation. ${error.message}`);
    } finally {
        setTeachBackLoadingState(false);
    }
}

function advanceTeachBackTopic(status) {
    if (!teachBackState.plan) return;

    const currentHistory = getCurrentTeachBackHistory();
    if (currentHistory) {
        currentHistory.status = status;
    }

    const nextIndex = teachBackState.currentTopicIdx + 1;
    if (nextIndex >= teachBackState.plan.topics.length) {
        renderTeachBackTopicStrip();
        finishTeachBackSession();
        return;
    }

    teachBackState.currentTopicIdx = nextIndex;
    teachBackState.stage = "explanation";
    teachBackState.currentPrompt = teachBackState.plan.topics[nextIndex].question;
    teachBackState.topicHistories[nextIndex].status = "active";
    renderTeachBackWorkspace();
}

function moveToNextTeachBackTopic() {
    const history = getCurrentTeachBackHistory();
    if (!history || !history.readyToAdvance) {
        alert("Finish the current clarification step or skip this topic to continue.");
        return;
    }
    advanceTeachBackTopic("completed");
}

function skipTeachBackTopic() {
    if (!teachBackState.plan) {
        alert("Generate a teach back path first.");
        return;
    }
    advanceTeachBackTopic("skipped");
}

function updateMnemonicMeta() {
    const subjectId = document.getElementById("mnSubject")?.value || "";
    const unitId = document.getElementById("mnUnit")?.value || "";
    const meta = document.getElementById("mnemonicMeta");
    const results = document.getElementById("mnemonicResults");
    if (!meta) return;
    if (results) results.innerHTML = "";

    if (!subjectId) {
        meta.textContent = "Choose a subject and unit from your library. Mnemonics only use extracted PDF, DOCX, or text content.";
        return;
    }

    if (!unitId) {
        meta.textContent = "Choose a unit to generate mnemonics from that uploaded material.";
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

function renderMnemonicSubjectOptions() {
    const subjectSelect = document.getElementById("mnSubject");
    if (!subjectSelect) return;

    const subjects = getMnemonicSubjectOptions();
    const previousValue = subjectSelect.value;
    subjectSelect.innerHTML = "";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = subjects.length ? "Select a subject" : "Add a subject and unit in Library first";
    subjectSelect.appendChild(placeholder);

    subjects.forEach((subject) => {
        const option = document.createElement("option");
        option.value = subject.id;
        option.textContent = subject.name;
        subjectSelect.appendChild(option);
    });

    if (subjects.some((subject) => subject.id === previousValue)) {
        subjectSelect.value = previousValue;
    }

    updateMnemonicUnits();
}

function updateMnemonicUnits() {
    const subject = findMnemonicSubjectById(document.getElementById("mnSubject")?.value || "");
    const unitSelect = document.getElementById("mnUnit");
    if (!unitSelect) return;

    unitSelect.innerHTML = "";
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = subject ? "Select a unit" : "Select a subject first";
    unitSelect.appendChild(placeholder);

    if (subject) {
        subject.units.forEach((unit) => {
            const option = document.createElement("option");
            option.value = unit.id;
            option.textContent = unit.name;
            unitSelect.appendChild(option);
        });
    }

    updateMnemonicMeta();
}

function setMnemonicLoadingState(isLoading) {
    const button = document.querySelector("#mnemonic .btn");
    if (button) {
        button.disabled = isLoading;
        button.textContent = isLoading ? "Generating..." : "✨ Generate Mnemonics";
    }
}

function renderMnemonicCards(items) {
    const container = document.getElementById("mnemonicResults");
    if (!container) return;

    container.innerHTML = items.map((item) => `
        <div class="mnemonic-card">
            <div class="mnemonic-keyword">${escapeHtml(item.mnemonic)}</div>
            <div class="mnemonic-meaning"><strong>${escapeHtml(item.concept)}</strong></div>
            <div class="mnemonic-line">${escapeHtml(item.whyItWorks)}</div>
            <div class="mnemonic-example">${escapeHtml(item.breakdown)}</div>
        </div>
    `).join("");
}

function renderMnemonicEmptyState(reason, suggestion) {
    const container = document.getElementById("mnemonicResults");
    if (!container) return;

    const title = /skill|practice/i.test(String(reason || ""))
        ? "Mnemonic not the best fit here."
        : "Mnemonic not required right now.";

    container.innerHTML = `
        <div class="mnemonic-empty">
            <strong>${escapeHtml(title)}</strong><br>
            ${escapeHtml(reason)}<br><br>
            ${escapeHtml(suggestion || "If you want one anyway, tell Teachio exactly what list, sequence, or grouped concept you want help memorizing.")}
        </div>
    `;
}

function updatePodcastMeta() {
    const subjectId = document.getElementById("podSubject")?.value || "";
    const unitId = document.getElementById("podUnit")?.value || "";
    const meta = document.getElementById("podcastMeta");
    const episode = document.getElementById("podcastEpisode");
    if (!meta) return;
    stopPodcastAudio();
    podcastAudioScript = "";
    if (episode) episode.style.display = "none";

    if (!subjectId) {
        meta.textContent = "Choose a subject and unit from your library. Podcasts only use extracted PDF, DOCX, or text content.";
        return;
    }

    if (!unitId) {
        meta.textContent = "Choose a unit to generate a study podcast from that uploaded material.";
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

function renderPodcastSubjectOptions() {
    const subjectSelect = document.getElementById("podSubject");
    if (!subjectSelect) return;

    const subjects = getPodcastSubjectOptions();
    const previousValue = subjectSelect.value;
    subjectSelect.innerHTML = "";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = subjects.length ? "Select a subject" : "Add a subject and unit in Library first";
    subjectSelect.appendChild(placeholder);

    subjects.forEach((subject) => {
        const option = document.createElement("option");
        option.value = subject.id;
        option.textContent = subject.name;
        subjectSelect.appendChild(option);
    });

    if (subjects.some((subject) => subject.id === previousValue)) {
        subjectSelect.value = previousValue;
    }

    updatePodcastUnits();
}

function updatePodcastUnits() {
    const subject = findPodcastSubjectById(document.getElementById("podSubject")?.value || "");
    const unitSelect = document.getElementById("podUnit");
    if (!unitSelect) return;

    unitSelect.innerHTML = "";
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = subject ? "Select a unit" : "Select a subject first";
    unitSelect.appendChild(placeholder);

    if (subject) {
        subject.units.forEach((unit) => {
            const option = document.createElement("option");
            option.value = unit.id;
            option.textContent = unit.name;
            unitSelect.appendChild(option);
        });
    }

    updatePodcastMeta();
}

