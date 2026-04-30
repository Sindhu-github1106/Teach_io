function getFlashcardSubjectOptions() {
    return getQuizSubjectOptions();
}

function findFlashcardSubjectById(subjectId) {
    return findQuizSubjectById(subjectId);
}

function sanitizeFlashcards(rawCards) {
    if (!Array.isArray(rawCards)) {
        throw new Error("Flashcard generator did not return a card list.");
    }

    const cards = rawCards.map((entry) => {
        const question = entry && typeof entry.question === "string" ? entry.question.trim() : "";
        const answer = entry && typeof entry.answer === "string" ? entry.answer.trim() : "";

        if (!question || !answer) {
            return null;
        }

        return { question, answer };
    }).filter(Boolean).slice(0, 10);

    if (cards.length < 4) {
        throw new Error("Not enough useful flashcards were generated from the uploaded content.");
    }

    return cards;
}

async function generateFlashcardData(match) {
    const sourceText = (match.unit.notes || "").trim();
    if (!sourceText) {
        throw new Error("Import a PDF, DOCX, or TXT for this unit before generating flashcards.");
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
                        "You create study flashcards for students.",
                        "Use only the provided extracted study material.",
                        "Do not use outside knowledge or unsupported facts.",
                        "PERSONALIZATION: The student's interests are: " + userContext.interests_str + ". The student is in: " + userContext.grade + ".",
                        "When possible, use examples and contexts that relate to the student's interests in the question and answer.",
                        "Return only valid JSON.",
                        "Return exactly an array of 6 to 8 objects.",
                        "Each object must have: question and answer.",
                        "question should be short, clear, and recall-oriented.",
                        "answer should be concise, accurate, and easy to review on the back of a flashcard."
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
                        "Create personalized study flashcards from the extracted material below.",
                        "Tailor them to the student's interests and grade level where appropriate.",
                        "The front of each flashcard should ask a meaningful question.",
                        "The back should answer it clearly in 1 to 3 short sentences or lines.",
                        "Cover key definitions, relationships, steps, or core ideas from the material.",
                        "Do not include anything that is not explicitly supported by the source text.",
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

    return sanitizeFlashcards(extractJsonArray(reply));
}

function updateFlashcardMeta() {
    const subjectId = document.getElementById("fcSubject")?.value || "";
    const unitId = document.getElementById("fcUnit")?.value || "";
    const meta = document.getElementById("flashcardMeta");
    const deck = document.getElementById("flashcardsDeck");
    if (!meta) return;

    if (deck) deck.style.display = "none";

    if (!subjectId) {
        meta.textContent = "Choose a subject and unit from your library. Flashcards only use extracted PDF, DOCX, or text content.";
        return;
    }

    if (!unitId) {
        meta.textContent = "Choose a unit to generate flashcards from that uploaded material.";
        return;
    }

    const match = findUnit(unitId);
    if (!match) {
        meta.textContent = "That unit could not be found. Try reselecting it.";
        return;
    }

    meta.textContent = match.unit.notes.trim()
        ? `Ready to turn ${match.unit.name} into quick recall cards from ${match.unit.notes.trim().length} characters of extracted notes.`
        : `No extracted text found in ${match.unit.name} yet. Import a PDF, DOCX, or TXT in Library first.`;
}

function renderFlashcardSubjectOptions() {
    const subjectSelect = document.getElementById("fcSubject");
    if (!subjectSelect) return;

    const subjects = getFlashcardSubjectOptions();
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

    updateFlashcardUnits();
}

function updateFlashcardUnits() {
    const subject = findFlashcardSubjectById(document.getElementById("fcSubject")?.value || "");
    const unitSelect = document.getElementById("fcUnit");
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

    updateFlashcardMeta();
}

function setFlashcardLoadingState(isLoading) {
    const button = document.querySelector("#flashcards .btn");
    if (button) {
        button.disabled = isLoading;
        button.textContent = isLoading ? "Generating..." : "Generate Flashcards";
    }
}

function renderFlashcards(cards, match) {
    const deck = document.getElementById("flashcardsDeck");
    const title = document.getElementById("flashcardsTitle");
    const source = document.getElementById("flashcardsSource");
    const count = document.getElementById("flashcardsCount");
    const grid = document.getElementById("flashcardsGrid");
    if (!deck || !title || !source || !count || !grid) return;

    title.textContent = `${match.subject.name} - ${match.unit.name}`;
    source.textContent = `Generated only from ${match.unit.sourceFileName || "your uploaded study material"}. Tap any card to flip it.`;
    count.textContent = `${cards.length} ${cards.length === 1 ? "card" : "cards"}`;
    grid.innerHTML = cards.map((card, index) => `
        <article class="flashcard" id="flashcard-${index}">
            <button class="flashcard-toggle" type="button" onclick="toggleFlashcard(${index})">
                <div class="flashcard-inner">
                    <div class="flashcard-face flashcard-front">
                        <div class="flashcard-face-top">
                            <div class="flashcard-badge">Question</div>
                            <div class="flashcard-number">${index + 1}</div>
                        </div>
                        <div class="flashcard-body">
                            <div class="flashcard-prompt">${escapeHtml(card.question)}</div>
                        </div>
                        <div class="flashcard-hint">Tap to reveal the answer</div>
                    </div>
                    <div class="flashcard-face flashcard-back">
                        <div class="flashcard-face-top">
                            <div class="flashcard-badge">Answer</div>
                            <div class="flashcard-number">${index + 1}</div>
                        </div>
                        <div class="flashcard-body">
                            <div class="flashcard-answer">${escapeHtml(card.answer).replace(/\n/g, "<br>")}</div>
                        </div>
                        <div class="flashcard-hint">Tap to flip back to the question</div>
                    </div>
                </div>
            </button>
        </article>
    `).join("");
    deck.style.display = "block";
}

function toggleFlashcard(index) {
    const card = document.getElementById(`flashcard-${index}`);
    if (card) {
        card.classList.toggle("flipped");
    }
}

function setAssignmentLoadingState(isLoading) {
    const button = document.querySelector("#assignment .btn");
    if (button) {
        button.disabled = isLoading;
        button.textContent = isLoading ? "Grading..." : "Grade Assignment";
    }
}

function renderAssignmentList(containerId, items) {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.innerHTML = items.map((item) => `
        <div class="assignment-list-item">${escapeHtml(item)}</div>
    `).join("");
}

function renderAssignmentBreakdown(items, maxScore) {
    const container = document.getElementById("assignmentBreakdown");
    if (!container) return;

    container.innerHTML = items.map((item) => `
        <div class="assignment-breakdown-row">
            <div class="assignment-breakdown-head">
                <span>${escapeHtml(item.criterion)}</span>
                <span>${escapeHtml(String(item.score))} / ${escapeHtml(String(maxScore))}</span>
            </div>
            <div class="assignment-breakdown-note">${escapeHtml(item.note)}</div>
        </div>
    `).join("");
}

function renderAssignmentResults(result, maxScore) {
    const results = document.getElementById("assignmentResults");
    const score = document.getElementById("assignmentScore");
    const summaryTitle = document.getElementById("assignmentSummaryTitle");
    const summary = document.getElementById("assignmentSummary");
    if (!results || !score || !summaryTitle || !summary) return;

    score.textContent = `${result.predictedScore}/${maxScore}`;
    summaryTitle.textContent = "Estimated Grade";
    summary.textContent = result.summary;
    renderAssignmentList("assignmentStrengths", result.strengths);
    renderAssignmentList("assignmentImprovements", result.improvements);
    renderAssignmentBreakdown(result.breakdown, maxScore);
    results.style.display = "block";
}

async function gradeAssignment() {
    const assignmentText = document.getElementById("assignmentText")?.value.trim() || "";
    const rubricText = document.getElementById("assignmentRubric")?.value.trim() || "";
    const outOfRaw = document.getElementById("assignmentOutOf")?.value || "";
    const maxScore = Number(outOfRaw);

    if (!assignmentText) {
        alert("Upload or paste the assignment text first.");
        return;
    }

    if (!rubricText) {
        alert("Paste the rubric first.");
        return;
    }

    if (!Number.isFinite(maxScore) || maxScore <= 0) {
        alert("Enter a valid maximum score.");
        return;
    }

    setAssignmentLoadingState(true);

    try {
        const result = await gradeAssignmentData(assignmentText, rubricText, maxScore);
        renderAssignmentResults(result, maxScore);
    } catch (error) {
        alert(`Couldn't grade assignment. ${error.message}`);
    } finally {
        setAssignmentLoadingState(false);
    }
}

async function generateFlashcards() {
    const subjectId = document.getElementById("fcSubject")?.value || "";
    const unitId = document.getElementById("fcUnit")?.value || "";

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
        alert("Import a PDF, DOCX, or TXT for this unit before generating flashcards.");
        return;
    }

    setFlashcardLoadingState(true);
    updateFlashcardMeta();

    try {
        const cards = await generateFlashcardData(match);
        renderFlashcards(cards, match);
    } catch (error) {
        alert(`Couldn't generate flashcards. ${error.message}`);
    } finally {
        setFlashcardLoadingState(false);
    }
}

function setPodcastLoadingState(isLoading) {
    const button = document.querySelector("#podcast .btn");
    if (button) {
        button.disabled = isLoading;
        button.textContent = isLoading ? "Generating..." : "🎙 Generate Podcast Episode";
    }
    if (isLoading) {
        updatePodcastAudioStatus("Generating episode audio script...");
    }
}

function renderPodcastEpisode(data, match) {
    const episode = document.getElementById("podcastEpisode");
    const title = document.getElementById("podcastTitle");
    const desc = document.getElementById("podcastDesc");
    const segments = document.getElementById("podcastSegments");
    const script = document.getElementById("podcastScript");
    if (!episode || !title || !desc || !segments || !script) return;

    title.textContent = data.title;
    desc.textContent = `${data.description} Generated only from ${match.unit.sourceFileName || "your uploaded study material"}.`;
    segments.innerHTML = data.segments.map((segment) => `
        <div class="podcast-card">
            <div class="podcast-title">${escapeHtml(segment.heading)}</div>
            <div class="podcast-desc">${escapeHtml(segment.summary)}</div>
        </div>
    `).join("");
    script.textContent = data.script;
    podcastAudioScript = data.script;
    episode.style.display = "block";
    updatePodcastAudioStatus(getSpeechSynthesisInstance() ? "Audio is ready. Press play to listen." : "Text-to-speech is not supported in this browser.");
    updatePodcastAudioButtons();
}

function getSpeechSynthesisInstance() {
    return typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
}

function updatePodcastAudioStatus(message) {
    const status = document.getElementById("podcastAudioStatus");
    if (status) {
        status.textContent = message;
    }
}

function updatePodcastAudioButtons() {
    const synth = getSpeechSynthesisInstance();
    const playBtn = document.getElementById("podcastPlayBtn");
    const pauseBtn = document.getElementById("podcastPauseBtn");
    const stopBtn = document.getElementById("podcastStopBtn");
    const hasAudio = Boolean(podcastAudioScript && synth);

    if (playBtn) {
        playBtn.disabled = !hasAudio;
    }
    if (pauseBtn) {
        pauseBtn.disabled = !hasAudio || !synth.speaking;
    }
    if (stopBtn) {
        stopBtn.disabled = !hasAudio || (!synth.speaking && !synth.pending);
    }
}

function stopPodcastAudio() {
    const synth = getSpeechSynthesisInstance();
    if (!synth) {
        updatePodcastAudioStatus("Text-to-speech is not supported in this browser.");
        return;
    }

    synth.cancel();
    podcastUtterance = null;
    updatePodcastAudioStatus(podcastAudioScript ? "Audio stopped. Press play to listen again." : "Generate a podcast episode first.");
    updatePodcastAudioButtons();
}

function pausePodcastAudio() {
    const synth = getSpeechSynthesisInstance();
    if (!synth || !podcastAudioScript) {
        return;
    }

    if (synth.speaking && !synth.paused) {
        synth.pause();
        updatePodcastAudioStatus("Audio paused.");
    } else if (synth.paused) {
        synth.resume();
        updatePodcastAudioStatus("Audio resumed.");
    }

    updatePodcastAudioButtons();
}

function playPodcastAudio() {
    const synth = getSpeechSynthesisInstance();
    if (!synth) {
        updatePodcastAudioStatus("Text-to-speech is not supported in this browser.");
        updatePodcastAudioButtons();
        return;
    }

    if (!podcastAudioScript) {
        updatePodcastAudioStatus("Generate a podcast episode first.");
        updatePodcastAudioButtons();
        return;
    }

    if (synth.paused) {
        synth.resume();
        updatePodcastAudioStatus("Audio resumed.");
        updatePodcastAudioButtons();
        return;
    }

    if (synth.speaking) {
        synth.cancel();
    }

    const utterance = new SpeechSynthesisUtterance(podcastAudioScript);
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.onstart = () => {
        updatePodcastAudioStatus("Playing audio...");
        updatePodcastAudioButtons();
    };
    utterance.onend = () => {
        podcastUtterance = null;
        updatePodcastAudioStatus("Audio finished. Press play to listen again.");
        updatePodcastAudioButtons();
    };
    utterance.onerror = () => {
        podcastUtterance = null;
        updatePodcastAudioStatus("Audio playback failed in this browser.");
        updatePodcastAudioButtons();
    };

    podcastUtterance = utterance;
    synth.speak(utterance);
    updatePodcastAudioButtons();
}

function renderQuizSubjectOptions() {
    const subjectSelect = document.getElementById("quizSubject");
    if (!subjectSelect) return;

    const subjects = getQuizSubjectOptions();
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

    updateUnits();
}

function setQuizLoadingState(isLoading) {
    const setup = document.getElementById("quizSetup");
    const button = setup ? setup.querySelector(".btn") : null;
    if (button) {
        button.disabled = isLoading;
        button.textContent = isLoading ? "Generating..." : "🎯 Generate Quiz";
    }
}

function updateUnits() {
    const subject = findQuizSubjectById(document.getElementById("quizSubject").value);
    const unitSelect = document.getElementById("quizUnit");
    if (!unitSelect) return;

    unitSelect.innerHTML = "";
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = subject ? "Select a unit" : "Select a subject first";
    unitSelect.appendChild(placeholder);

    if (subject) {
        const finalOption = document.createElement("option");
        finalOption.value = "__all_units__";
        finalOption.textContent = "All units (Final Evaluation)";
        unitSelect.appendChild(finalOption);

        subject.units.forEach((unit) => {
            const option = document.createElement("option");
            option.value = unit.id;
            option.textContent = unit.name;
            unitSelect.appendChild(option);
        });
    }

    updateQuizSourceMeta();
}

async function startQuiz() {
    const subjectId = document.getElementById("quizSubject").value;
    const unitId = document.getElementById("quizUnit").value;

    if (!subjectId) {
        alert("Select a subject from your library first.");
        return;
    }

    if (!unitId) {
        alert("Select a unit first.");
        return;
    }

    const subject = findQuizSubjectById(subjectId);
    if (!subject) {
        alert("That subject could not be found. Try reselecting it.");
        return;
    }

    if (unitId === "__all_units__") {
        const unitsWithNotes = subject.units.filter((unit) => String(unit.notes || "").trim());
        if (!unitsWithNotes.length) {
            alert("Import notes into one or more units in this subject before running the final evaluation.");
            return;
        }

        setQuizLoadingState(true);
        updateQuizSourceMeta();

        try {
            const quizPayload = await generateSubjectFinalEvaluation(subject);
            const questions = quizPayload.questions;

            quizState = {
                questions,
                currentIdx: 0,
                answers: new Array(questions.length).fill(null),
                subjectId: subject.id,
                subject: subject.name,
                unitId: "__all_units__",
                unit: "Final Evaluation",
                sourceLabel: quizPayload.sourceLabel,
                focusConcepts: quizPayload.focusConcepts || [],
                isFinalEvaluation: true
            };

            document.getElementById("quizSetup").style.display = "none";
            document.getElementById("quizPanel").style.display = "block";
            document.getElementById("resultsPanel").style.display = "none";

            document.getElementById("quizTitle").textContent = `${subject.name} - Final Evaluation`;
            const quizContextLabel = document.getElementById("quizContextLabel");
            if (quizContextLabel) {
                quizContextLabel.textContent = `Generated from ${quizState.sourceLabel}. A perfect score marks the subject as fully mastered.`;
            }
            document.getElementById("qTotal").textContent = quizState.questions.length;

            displayQuestion();
        } catch (error) {
            alert(`Couldn't generate final evaluation. ${error.message}`);
        } finally {
            setQuizLoadingState(false);
        }
        return;
    }

    const match = findUnit(unitId);
    if (!match || match.subject.id !== subjectId) {
        alert("That unit could not be found. Try reselecting it.");
        return;
    }

    if (!match.unit.notes.trim()) {
        alert("Import a PDF, DOCX, or TXT for this unit before generating a quiz.");
        return;
    }

    setQuizLoadingState(true);
    updateQuizSourceMeta();

    try {
        const quizPayload = await generateQuizFromUnit(match);
        const questions = quizPayload.questions;

        quizState = {
            questions,
            currentIdx: 0,
            answers: new Array(questions.length).fill(null),
            subjectId: match.subject.id,
            subject: match.subject.name,
            unitId: match.unit.id,
            unit: match.unit.name,
            sourceLabel: match.unit.sourceFileName || "uploaded material",
            focusConcepts: quizPayload.focusConcepts || [],
            isFinalEvaluation: false
        };

        document.getElementById("quizSetup").style.display = "none";
        document.getElementById("quizPanel").style.display = "block";
        document.getElementById("resultsPanel").style.display = "none";

        document.getElementById("quizTitle").textContent = `${match.subject.name} • ${match.unit.name}`;
        const quizContextLabel = document.getElementById("quizContextLabel");
        if (quizContextLabel) {
            quizContextLabel.textContent = `Generated only from ${quizState.sourceLabel}.`;
        }
        document.getElementById("qTotal").textContent = quizState.questions.length;

        displayQuestion();
    } catch (error) {
        alert(`Couldn't generate quiz. ${error.message}`);
    } finally {
        setQuizLoadingState(false);
    }
}

async function generateMindMap() {
    const subjectId = document.getElementById("mmSubject")?.value || "";
    const unitId = document.getElementById("mmUnit")?.value || "";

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
        alert("Import a PDF, DOCX, or TXT for this unit before generating a mind map.");
        return;
    }

    setMindMapLoadingState(true);
    updateMindMapMeta();

    try {
        const mindMapData = await generateMindMapData(match);
        renderMindMap(mindMapData, match);
    } catch (error) {
        alert(`Couldn't generate mind map. ${error.message}`);
    } finally {
        setMindMapLoadingState(false);
    }
}

async function submitTeachBack() {
    await handleTeachBackSubmission();
}

async function generateMnemonics() {
    const subjectId = document.getElementById("mnSubject")?.value || "";
    const unitId = document.getElementById("mnUnit")?.value || "";
    const focus = document.getElementById("mnFocus")?.value.trim() || "";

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
        alert("Import a PDF, DOCX, or TXT for this unit before generating mnemonics.");
        return;
    }

    setMnemonicLoadingState(true);
    updateMnemonicMeta();

    try {
        const result = await generateMnemonicData(match, focus);
        if (result.needsMnemonic) {
            renderMnemonicCards(result.items);
        } else {
            renderMnemonicEmptyState(result.reason, result.suggestion);
        }
    } catch (error) {
        alert(`Couldn't generate mnemonics. ${error.message}`);
    } finally {
        setMnemonicLoadingState(false);
    }
}

async function generatePodcast() {
    const subjectId = document.getElementById("podSubject")?.value || "";
    const unitId = document.getElementById("podUnit")?.value || "";
    const style = document.getElementById("podStyle")?.value || "friendly recap";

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
        alert("Import a PDF, DOCX, or TXT for this unit before generating a podcast.");
        return;
    }

    setPodcastLoadingState(true);
    updatePodcastMeta();

    try {
        const result = await generatePodcastData(match, style);
        renderPodcastEpisode(result, match);
    } catch (error) {
        alert(`Couldn't generate podcast. ${error.message}`);
    } finally {
        setPodcastLoadingState(false);
    }
}

function toggleSwitch(el) {
    el.classList.toggle("on");
}

document.addEventListener("DOMContentLoaded", () => {
    showAuthTab("login");
    if (currentUser) {
        enterApp(currentUser);
    } else {
        document.getElementById("authScreen").style.display = "flex";
        document.getElementById("appShell").style.display = "none";
    }
});
