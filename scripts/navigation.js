function showPage(page) {
    const pagesContainer = document.querySelector(".pages-container");
    const targetPage = document.getElementById(page);
    if (!targetPage) return;

    document.querySelectorAll(".page").forEach((entry) => {
        entry.classList.remove("active");
    });
    targetPage.classList.add("active");

    document.querySelectorAll(".nav-item").forEach((item) => {
        item.classList.toggle("active", item.dataset.page === page);
    });

    const titles = {
        dashboard: "Dashboard",
        library: "Library",
        quizzes: "Quizzes",
        study: "Study Assistant",
        mindmap: "Mind Maps",
        mnemonic: "Mnemonics",
        teachback: "Teach Back",
        podcast: "Podcasts",
        flashcards: "Flashcards",
        assignment: "Assignment Grader",
        profile: "Profile"
    };
    document.getElementById("pageTitle").textContent = titles[page] || "Teachio";

    if (pagesContainer) {
        pagesContainer.scrollTop = 0;
        pagesContainer.scrollTo({ top: 0, left: 0, behavior: "auto" });
    }

    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
}
