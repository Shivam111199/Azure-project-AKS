const test = require("node:test");
const assert = require("node:assert/strict");
const { QUESTIONS, QUIZ_ID, publicQuestions, scoreAnswers, isUuid } = require("./server");

function validSubmission() {
  return {
    attemptId: "4c7d3123-738d-4c50-8b66-78896b11ca23",
    learnerId: "99677ff6-708c-459d-ad59-4d5d1b043701",
    quizId: QUIZ_ID,
    answers: Object.fromEntries(QUESTIONS.map((question) => [question.id, question.answer])),
    durationSeconds: 75
  };
}

test("scores every question on the server and returns a percentage", () => {
  const submission = validSubmission();
  submission.answers[QUESTIONS[0].id] = (QUESTIONS[0].answer + 1) % QUESTIONS[0].options.length;

  assert.deepEqual(scoreAnswers(submission), {
    score: QUESTIONS.length - 1,
    totalQuestions: QUESTIONS.length,
    percentage: Number((((QUESTIONS.length - 1) / QUESTIONS.length) * 100).toFixed(2))
  });
});

test("rejects missing, unexpected, or out-of-range answers", () => {
  const missing = validSubmission();
  delete missing.answers[QUESTIONS[0].id];
  assert.throws(() => scoreAnswers(missing), /Answer every question/);

  const unexpected = validSubmission();
  unexpected.answers.extra = 0;
  assert.throws(() => scoreAnswers(unexpected), /Answer every question/);

  const invalid = validSubmission();
  invalid.answers[QUESTIONS[0].id] = QUESTIONS[0].options.length;
  assert.throws(() => scoreAnswers(invalid), /Invalid answer/);
});

test("rejects invalid identifiers, quiz IDs, and durations", () => {
  const submission = validSubmission();
  submission.learnerId = "not-a-uuid";
  assert.throws(() => scoreAnswers(submission), /valid UUIDs/);

  const wrongQuiz = validSubmission();
  wrongQuiz.quizId = "other-quiz";
  assert.throws(() => scoreAnswers(wrongQuiz), /Unknown quiz/);

  const invalidDuration = validSubmission();
  invalidDuration.durationSeconds = 86401;
  assert.throws(() => scoreAnswers(invalidDuration), /Duration must be/);
});

test("does not publish answer keys or explanations to quiz clients", () => {
  const clientQuestions = publicQuestions();
  assert.equal(clientQuestions.length, QUESTIONS.length);
  assert.ok(clientQuestions.every((question) => !("answer" in question) && !("explanation" in question)));
});

test("accepts only RFC 4122 UUID strings for learner and attempt IDs", () => {
  assert.equal(isUuid("4c7d3123-738d-4c50-8b66-78896b11ca23"), true);
  assert.equal(isUuid("invalid"), false);
});
