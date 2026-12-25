const questions = [
  {
    question: "What is the primary purpose of an Azure Virtual Network (VNet)?",
    options: [
      "To store application source code",
      "To provide a private network for Azure resources",
      "To build Docker images",
      "To manage DNS registration"
    ],
    answer: 1,
    explanation: "A VNet provides private network connectivity for Azure resources such as virtual machines."
  },
  {
    question: "What is a Docker image?",
    options: [
      "A running instance of a container",
      "A blueprint used to create containers",
      "A Kubernetes node",
      "A virtual network subnet"
    ],
    answer: 1,
    explanation: "An image is the packaged template from which containers are created."
  },
  {
    question: "In Kubernetes, what is the smallest deployable unit?",
    options: ["Cluster", "Node", "Pod", "Service"],
    answer: 2,
    explanation: "A Pod is the smallest deployable unit in Kubernetes and can contain one or more containers."
  },
  {
    question: "What does a Kubernetes Service provide?",
    options: [
      "A stable network endpoint for accessing a set of Pods",
      "A replacement for a container image",
      "A Linux package manager",
      "A Dockerfile generator"
    ],
    answer: 0,
    explanation: "A Service provides a stable way to reach matching Pods even when Pods are replaced."
  },
  {
    question: "Which command is commonly used to build a Docker image?",
    options: ["kubectl apply", "docker build", "az group create", "systemctl start"],
    answer: 1,
    explanation: "The docker build command builds an image using a Dockerfile and build context."
  }
];

const questionsContainer = document.getElementById("questions-container");
const quizForm = document.getElementById("quiz-form");
const questionCount = document.getElementById("question-count");
const resultPanel = document.getElementById("result");
const scoreTitle = document.getElementById("score-title");
const scoreMessage = document.getElementById("score-message");

function renderQuestions() {
  questionsContainer.innerHTML = questions.map((item, index) => `
    <article class="question">
      <h3><span class="question-number">Q${index + 1}.</span>${item.question}</h3>
      <div class="options">
        ${item.options.map((option, optionIndex) => `
          <label class="option">
            <input type="radio" name="question-${index}" value="${optionIndex}">
            <span>${option}</span>
          </label>
        `).join("")}
      </div>
    </article>
  `).join("");
  updateAnsweredCount();
}

function updateAnsweredCount() {
  const answered = questions.filter((_, index) =>
    document.querySelector(`input[name="question-${index}"]:checked`)
  ).length;
  questionCount.textContent = `${answered} / ${questions.length} answered`;
}

questionsContainer.addEventListener("change", updateAnsweredCount);

quizForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const unanswered = questions.findIndex((_, index) =>
    !document.querySelector(`input[name="question-${index}"]:checked`)
  );

  if (unanswered !== -1) {
    const firstInput = document.querySelector(`input[name="question-${unanswered}"]`);
    firstInput.focus();
    alert(`Please answer question ${unanswered + 1} before submitting.`);
    return;
  }

  let score = 0;
  const review = questions.map((item, index) => {
    const selected = Number(document.querySelector(`input[name="question-${index}"]:checked`).value);
    const correct = selected === item.answer;
    if (correct) score += 1;
    return `Q${index + 1}: ${correct ? "Correct" : "Incorrect"}. ${item.explanation}`;
  });

  scoreTitle.textContent = `You scored ${score} out of ${questions.length}`;
  scoreMessage.textContent = `${score === questions.length ? "Excellent work!" : "Keep practising!"} ${review.join(" ")}`;
  resultPanel.hidden = false;
  resultPanel.scrollIntoView({ behavior: "smooth", block: "center" });
});

function resetExam() {
  quizForm.reset();
  resultPanel.hidden = true;
  updateAnsweredCount();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.getElementById("reset-button").addEventListener("click", resetExam);
document.getElementById("retake-button").addEventListener("click", resetExam);

renderQuestions();
