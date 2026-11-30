let questions = [];

let currentQuestion = 0;
let score = 0;
let selectedAnswer = null;
let timeLeft = 300;
let timerInterval = null;
let quizFinished = false;

const homeScreen = document.getElementById("home-screen");
const quizScreen = document.getElementById("quiz-screen");
const resultScreen = document.getElementById("result-screen");

const startBtn = document.getElementById("start-btn");
const nextBtn = document.getElementById("next-btn");
const restartBtn = document.getElementById("restart-btn");

const questionElement = document.getElementById("question");
const optionsElement = document.getElementById("options");
const questionCount = document.getElementById("question-count");
const timerElement = document.getElementById("timer");
const progressBar = document.getElementById("progress-bar");
const resultDetails = document.getElementById("result-details");

// Start Quiz
async function startQuiz() {
    clearInterval(timerInterval);
    startBtn.disabled = true;

    try {
        const selectedCategory = document.getElementById("category-select").value;
const response = await fetch("/api/questions?category=" + encodeURIComponent(selectedCategory));
        const data = await response.json();

        if (!response.ok || !data.success) {
    throw new Error("প্রশ্ন লোড করা যায়নি");
}

if (!data.questions.length) {
    alert("এই বিষয়ে এখনো কোনো প্রশ্ন যোগ করা হয়নি। অন্য বিষয় নির্বাচন করুন।");
    return;
}

        questions = data.questions;

        currentQuestion = 0;
        score = 0;
        timeLeft = 300;
        quizFinished = false;

        homeScreen.classList.add("hidden");
        resultScreen.classList.add("hidden");
        quizScreen.classList.remove("hidden");

        showQuestion();
        updateTimer();

        timerInterval = setInterval(() => {
            timeLeft--;
            updateTimer();

            if (timeLeft <= 0) {
                finishQuiz();
            }
        }, 1000);

    } catch (error) {
        alert("সার্ভার থেকে প্রশ্ন পাওয়া যায়নি। আবার চেষ্টা করুন।");
        homeScreen.classList.remove("hidden");
        quizScreen.classList.add("hidden");
    } finally {
        startBtn.disabled = false;
    }
}

// Show Question
function showQuestion() {
    selectedAnswer = null;
    nextBtn.disabled = true;

    const current = questions[currentQuestion];

    questionCount.textContent =
        `প্রশ্ন ${currentQuestion + 1} / ${questions.length}`;

    questionElement.textContent = current.question;
    optionsElement.innerHTML = "";

    progressBar.style.width =
        `${(currentQuestion / questions.length) * 100}%`;

    current.options.forEach((option, index) => {
        const button = document.createElement("button");

        button.className = "option";
        button.textContent = option;

        button.addEventListener("click", () => {
            selectAnswer(index);
        });

        optionsElement.appendChild(button);
    });

    nextBtn.textContent =
        currentQuestion === questions.length - 1
            ? "ফলাফল দেখুন"
            : "পরবর্তী প্রশ্ন";
}

// Check Answer Through Server
async function selectAnswer(index) {
    if (selectedAnswer !== null || quizFinished) return;

    selectedAnswer = index;

    const current = questions[currentQuestion];
    const buttons = optionsElement.querySelectorAll(".option");

    buttons.forEach(button => {
        button.disabled = true;
    });

    nextBtn.disabled = true;

    try {
        const response = await fetch("/api/answer", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                questionId: current.id,
                answer: current.options[index]
            })
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error("উত্তর যাচাই করা যায়নি");
        }

        buttons.forEach((button, buttonIndex) => {
            if (buttonIndex === data.correctIndex) {
                button.classList.add("correct");
            }

            if (
                buttonIndex === index &&
                !data.correct
            ) {
                button.classList.add("wrong");
            }
        });

        if (data.correct) {
            score += 10;
        }

        nextBtn.disabled = false;

    } catch (error) {
        alert("উত্তর যাচাই করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।");

        selectedAnswer = null;

        buttons.forEach(button => {
            button.disabled = false;
        });
    }
}

// Next Question
function nextQuestion() {
    if (selectedAnswer === null || quizFinished) return;

    currentQuestion++;

    if (currentQuestion < questions.length) {
        showQuestion();
    } else {
        finishQuiz();
    }
}

// Timer
function updateTimer() {
    const minutes = Math.floor(timeLeft / 60);
    const seconds = timeLeft % 60;

    timerElement.textContent =
        `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

// Finish Quiz
async function finishQuiz() {
    if (quizFinished) return;

    quizFinished = true;
    clearInterval(timerInterval);

    quizScreen.classList.add("hidden");
    resultScreen.classList.remove("hidden");

    progressBar.style.width = "100%";

    const totalMarks = questions.length * 10;
    const correctAnswers = score / 10;
    const wrongAnswers = questions.length - correctAnswers;
    const percentage = (score / totalMarks) * 100;

    resultDetails.innerHTML = `
        <div class="result-congratulations">
            ${percentage === 100 ? "🎉 অসাধারণ! সব প্রশ্নের সঠিক উত্তর!" : "👏 কুইজ সম্পন্ন করেছেন!"}
        </div>
        <div class="result-score-card">
            <span>আপনার স্কোর</span>
            <strong>${score}<small> / ${totalMarks}</small></strong>
            <span class="result-percentage">${percentage}%</span>
        </div>
        <div class="result-stats">
            <p>মোট প্রশ্ন: ${questions.length}</p>
            <p>সঠিক উত্তর: ${correctAnswers}</p>
            <p>ভুল উত্তর: ${wrongAnswers}</p>
        </div>
    `;

    let playerName = prompt("আপনার নাম লিখুন:");
const historyButton = document.createElement("button");
    historyButton.textContent = "আমার আগের ফলাফল";
    historyButton.className = "history-btn";
    resultDetails.appendChild(historyButton);

    historyButton.addEventListener("click", async () => {
        historyButton.disabled = true;
        historyButton.textContent = "লোড হচ্ছে...";

        try {
            const response = await fetch(
                `/api/player/${encodeURIComponent(playerName.trim())}`
            );
            const data = await response.json();

            const oldHistory = resultDetails.querySelector(".history-list");
            if (oldHistory) oldHistory.remove();

            const historyList = document.createElement("div");
            historyList.className = "history-list";

            if (data.success && data.history.length) {
                data.history.forEach((item, index) => {
                    const entry = document.createElement("div");
                    entry.className = "history-item";
                    entry.textContent =
                        `${index + 1}. ${item.score}/${item.totalQuestions * 10} নম্বর — ${item.createdAt}`;
                    historyList.appendChild(entry);
                });
            } else {
                historyList.textContent = "আগের কোনো ফলাফল পাওয়া যায়নি।";
            }

            resultDetails.appendChild(historyList);
        } catch (error) {
            alert("আগের ফলাফল লোড করা যায়নি।");
        } finally {
            historyButton.disabled = false;
            historyButton.textContent = "আমার আগের ফলাফল";
        }
    });

    if (!playerName || !playerName.trim()) {
        playerName = "অতিথি";
    }

    try {
        await fetch("/api/results", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                playerName: playerName.trim(),
                score: score,
                totalQuestions: questions.length
            })
        });

        const response = await fetch("/api/results");
        const data = await response.json();

        if (data.success) {
            const heading = document.createElement("h3");
            heading.textContent = "🏆 Top 10 Leaderboard";
            heading.className = "leaderboard-heading";
            resultDetails.appendChild(heading);

            data.leaderboard.forEach((player, index) => {
                const item = document.createElement("p");
                item.textContent =
                    `${index + 1}. ${player.playerName} — ${player.score} নম্বর`;
                resultDetails.appendChild(item);
            });
        }
    } catch (error) {
        console.log("Leaderboard load failed:", error);
    }
}
// Button Events
startBtn.addEventListener("click", startQuiz);
nextBtn.addEventListener("click", nextQuestion);
restartBtn.addEventListener("click", startQuiz);
