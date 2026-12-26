const QUESTIONS_PER_PAGE = 5;
const QUIZ_ID = "cloud-fundamentals-v1";
const PAGE_NAMES = ["home", "practice", "history", "helper"];

const questionsContainer = document.getElementById("questions-container");
const quizStatus = document.getElementById("quiz-status");
const submitButton = document.getElementById("submit-exam");
const resultPanel = document.getElementById("result");
const helperForm = document.getElementById("helper-form");
const helperInput = document.getElementById("helper-question");
const helperAnswer = document.getElementById("helper-answer");
const attemptList = document.getElementById("attempt-list");
const historyStatus = document.getElementById("history-status");
const appStatus = document.getElementById("app-status");

let questions = [];
let learnerId;
let selectedAnswers = {};
let questionPage = 0;
let startedAt = Date.now();
let helperRequests = [];

const helperTopics = [
  {
    keywords: ["vnet", "virtual network"],
    answer: "An Azure Virtual Network (VNet) gives Azure resources private network connectivity. Subnets divide that address space into smaller network segments."
  },
  {
    keywords: ["docker image", "container image", "image"],
    answer: "A Docker image is a packaged, read-only template. A container is a running instance created from an image."
  },
  {
    keywords: ["pod"],
    answer: "A Pod is Kubernetes' smallest deployable unit. It contains one or more containers that share networking and can share storage."
  },
  {
    keywords: ["service", "stable endpoint"],
    answer: "A Kubernetes Service provides a stable network endpoint and load-balances traffic to matching Pods, even as Pods are replaced."
  },
  {
    keywords: ["readiness", "liveness", "probe", "health check"],
    answer: "A readiness probe controls whether a Pod receives traffic. A liveness probe detects a stuck container and can trigger a restart."
  },
  {
    keywords: ["deployment", "replica"],
    answer: "A Kubernetes Deployment manages a desired number of interchangeable Pods and rolls out updated application versions."
  }
];

function createId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function getLearnerId() {
  let id = localStorage.getItem("mcq-learner-id");
  if (!id) {
    id = createId();
    localStorage.setItem("mcq-learner-id", id);
  }
  return id;
}

function setStatus(element, message, isError = false) {
  element.textContent = message;
  element.hidden = !message;
  element.classList.toggle("is-error", isError);
}

async function requestJson(url, options) {
  const response = await fetch(url, options);
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || `Request failed (${response.status}).`);
  return payload;
}

function showPage() {
  const requestedPage = window.location.hash.slice(1);
  const activePage = PAGE_NAMES.includes(requestedPage) ? requestedPage : "home";
  document.querySelectorAll("[data-page]").forEach((page) => {
    page.hidden = page.dataset.page !== activePage;
  });
  document.querySelectorAll("[data-nav]").forEach((link) => {
    if (link.dataset.nav === activePage) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  if (activePage === "history") loadHistory();
}

function renderCurrentQuestionPage() {
  const start = questionPage * QUESTIONS_PER_PAGE;
  const pageQuestions = questions.slice(start, start + QUESTIONS_PER_PAGE);
  questionsContainer.replaceChildren();
  document.getElementById("question-page-label").textContent =
    `Question page ${questionPage + 1} of ${Math.ceil(questions.length / QUESTIONS_PER_PAGE)}`;
  document.getElementById("page-progress").textContent =
    `${Object.keys(selectedAnswers).length} of ${questions.length} answered`;
  document.getElementById("previous-page").disabled = questionPage === 0;
  const lastPage = questionPage === Math.ceil(questions.length / QUESTIONS_PER_PAGE) - 1;
  document.getElementById("next-page").hidden = lastPage;
  submitButton.hidden = !lastPage;

  pageQuestions.forEach((item, offset) => {
    const questionIndex = start + offset;
    const article = document.createElement("article");
    article.className = "question";
    const heading = document.createElement("h2");
    heading.className = "question-title";
    heading.textContent = `Q${questionIndex + 1}. ${item.question}`;
    const options = document.createElement("div");
    options.className = "options";

    item.options.forEach((option, optionIndex) => {
      const label = document.createElement("label");
      label.className = "option";
      const input = document.createElement("input");
      input.type = "radio";
      input.name = item.id;
      input.value = String(optionIndex);
      input.checked = selectedAnswers[item.id] === optionIndex;
      const text = document.createElement("span");
      text.textContent = option;
      label.append(input, text);
      options.append(label);
    });

    article.append(heading, options);
    questionsContainer.append(article);
  });
  document.getElementById("question-count").textContent =
    `${Object.keys(selectedAnswers).length} / ${questions.length} answered`;
}

function resetExam() {
  selectedAnswers = {};
  questionPage = 0;
  startedAt = Date.now();
  resultPanel.hidden = true;
  setStatus(quizStatus, "");
  renderCurrentQuestionPage();
}

async function submitExam() {
  const unanswered = questions.findIndex((item) => selectedAnswers[item.id] === undefined);
  if (unanswered !== -1) {
    questionPage = Math.floor(unanswered / QUESTIONS_PER_PAGE);
    renderCurrentQuestionPage();
    setStatus(quizStatus, `Please answer question ${unanswered + 1} before submitting.`, true);
    questionsContainer.querySelector(`input[name="${questions[unanswered].id}"]`).focus();
    return;
  }

  submitButton.disabled = true;
  setStatus(quizStatus, "Saving your result…");
  try {
    const result = await requestJson("/api/attempts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        attemptId: createId(),
        learnerId,
        quizId: QUIZ_ID,
        answers: selectedAnswers,
        durationSeconds: Math.min(86400, Math.floor((Date.now() - startedAt) / 1000))
      })
    });
    document.getElementById("score-title").textContent =
      `You scored ${result.score} out of ${result.totalQuestions} (${result.percentage}%).`;
    document.getElementById("score-message").textContent =
      `${result.score === result.totalQuestions ? "Excellent work!" : "Keep practising!"} Your attempt has been saved.`;
    resultPanel.hidden = false;
    setStatus(quizStatus, "");
    resultPanel.scrollIntoView({ behavior: "smooth", block: "center" });
  } catch (error) {
    setStatus(quizStatus, `Your result could not be saved: ${error.message}`, true);
  } finally {
    submitButton.disabled = false;
  }
}

function formatDuration(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return minutes ? `${minutes}m ${remainder}s` : `${remainder}s`;
}

async function loadHistory() {
  setStatus(historyStatus, "Loading attempts…");
  attemptList.replaceChildren();
  try {
    const result = await requestJson(`/api/attempts?learnerId=${encodeURIComponent(learnerId)}`);
    if (result.attempts.length === 0) {
      setStatus(historyStatus, "No saved attempts yet. Complete a practice test to see your progress.");
      return;
    }
    setStatus(historyStatus, "");
    result.attempts.forEach((attempt) => {
      const row = document.createElement("tr");
      const date = document.createElement("td");
      date.textContent = new Date(attempt.submittedAt).toLocaleString();
      const score = document.createElement("td");
      score.textContent = `${attempt.score} / ${attempt.totalQuestions}`;
      const percentage = document.createElement("td");
      percentage.textContent = `${attempt.percentage}%`;
      const duration = document.createElement("td");
      duration.textContent = formatDuration(attempt.durationSeconds);
      row.append(date, score, percentage, duration);
      attemptList.append(row);
    });
  } catch (error) {
    setStatus(historyStatus, `Could not load your attempts: ${error.message}`, true);
  }
}

async function updateDashboard() {
  try {
    const result = await requestJson(`/api/attempts?learnerId=${encodeURIComponent(learnerId)}&limit=100`);
    const attempts = result.attempts;
    document.getElementById("attempt-total").textContent = String(attempts.length);
    document.getElementById("average-score").textContent = attempts.length
      ? `${Math.round(attempts.reduce((sum, item) => sum + item.percentage, 0) / attempts.length)}%`
      : "—";
    document.getElementById("latest-score").textContent = attempts.length
      ? `${attempts[0].score} / ${attempts[0].totalQuestions}`
      : "—";
  } catch (error) {
    setStatus(appStatus, `Your dashboard could not load saved progress: ${error.message}`, true);
  }
}

function answerHelper(question) {
  const normalized = question.trim().toLowerCase();
  if (/(password|secret|token|credential|api key|personal data)/.test(normalized)) {
    return "I can’t help with passwords, tokens, credentials or personal information. Please keep those details out of this page.";
  }
  const topic = helperTopics.find((entry) => entry.keywords.some((keyword) => normalized.includes(keyword)));
  return topic
    ? topic.answer
    : "I can only answer a few built-in Azure, Docker and Kubernetes study topics. Try asking about a VNet, Docker image, Pod, Service, Deployment or health probe.";
}

questionsContainer.addEventListener("change", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.type !== "radio") return;
  selectedAnswers[input.name] = Number(input.value);
  document.getElementById("question-count").textContent =
    `${Object.keys(selectedAnswers).length} / ${questions.length} answered`;
  document.getElementById("page-progress").textContent =
    `${Object.keys(selectedAnswers).length} of ${questions.length} answered`;
});

document.getElementById("previous-page").addEventListener("click", () => {
  questionPage = Math.max(0, questionPage - 1);
  renderCurrentQuestionPage();
});
document.getElementById("next-page").addEventListener("click", () => {
  questionPage = Math.min(Math.ceil(questions.length / QUESTIONS_PER_PAGE) - 1, questionPage + 1);
  renderCurrentQuestionPage();
});
document.getElementById("reset-button").addEventListener("click", resetExam);
submitButton.addEventListener("click", submitExam);
document.getElementById("refresh-history").addEventListener("click", loadHistory);
window.addEventListener("hashchange", showPage);

helperForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const now = Date.now();
  helperRequests = helperRequests.filter((time) => now - time < 60000);
  if (helperRequests.length >= 5) {
    helperAnswer.textContent = "Please wait a minute before asking another question.";
    return;
  }
  helperRequests.push(now);
  helperAnswer.textContent = answerHelper(helperInput.value);
  helperInput.value = "";
});

async function initialize() {
  try {
    learnerId = getLearnerId();
    const quiz = await requestJson("/api/questions");
    questions = quiz.questions;
    renderCurrentQuestionPage();
    showPage();
    await updateDashboard();
  } catch (error) {
    setStatus(appStatus, `The application could not start: ${error.message}`, true);
  }
}

initialize();
