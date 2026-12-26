const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { Pool } = require("pg");

const PORT = Number(process.env.PORT || 3000);
const QUIZ_ID = "cloud-fundamentals-v1";
const MAX_BODY_BYTES = 16 * 1024;
const PUBLIC_DIR = __dirname;

const QUESTIONS = [
  { id: "azure-vnet", category: "Azure", question: "What is the primary purpose of an Azure Virtual Network (VNet)?", options: ["To store application source code", "To provide private network connectivity for Azure resources", "To build Docker images", "To manage DNS registration"], answer: 1, explanation: "A VNet provides private network connectivity for Azure resources." },
  { id: "azure-rbac", category: "Azure", question: "What does Azure role-based access control (RBAC) help you manage?", options: ["Who can access Azure resources and what they can do", "Container image layers", "Kubernetes Pod scheduling", "DNS record expiration"], answer: 0, explanation: "Azure RBAC assigns permissions to users, groups and identities at a defined scope." },
  { id: "azure-blob", category: "Azure", question: "Which Azure service is designed for scalable object storage?", options: ["Azure Blob Storage", "Azure Virtual Network", "Azure Load Balancer", "Azure Monitor"], answer: 0, explanation: "Azure Blob Storage stores large amounts of unstructured object data." },
  { id: "azure-identity", category: "Azure", question: "What is the main benefit of a managed identity?", options: ["It removes the need to manage credentials in application code", "It makes a VM publicly accessible", "It builds container images", "It replaces a Kubernetes Service"], answer: 0, explanation: "Managed identities let supported Azure resources authenticate without storing credentials in code." },
  { id: "azure-monitor", category: "Azure", question: "Which service helps collect and query Azure resource metrics and logs?", options: ["Azure Monitor", "Azure Container Registry", "Azure DNS", "Azure Files"], answer: 0, explanation: "Azure Monitor collects, analyzes and acts on metrics and logs from Azure resources." },
  { id: "docker-image", category: "Docker", question: "What is a Docker image?", options: ["A running instance of a container", "A blueprint used to create containers", "A Kubernetes node", "A virtual network subnet"], answer: 1, explanation: "An image is the packaged template from which containers are created." },
  { id: "docker-build", category: "Docker", question: "Which command is commonly used to build an image from a Dockerfile?", options: ["kubectl apply", "docker build", "az group create", "systemctl start"], answer: 1, explanation: "docker build creates an image using a Dockerfile and build context." },
  { id: "dockerfile", category: "Docker", question: "Which Dockerfile instruction copies files from the build context into an image?", options: ["COPY", "EXPOSE", "CMD", "WORKDIR"], answer: 0, explanation: "COPY transfers files from the build context into the image filesystem." },
  { id: "docker-container", category: "Docker", question: "What is a container?", options: ["A running, isolated instance of an image", "A source code repository", "A Kubernetes cluster", "A persistent volume claim"], answer: 0, explanation: "A container is an isolated process created from an image." },
  { id: "docker-registry", category: "Docker", question: "What is the purpose of a container registry?", options: ["To store and distribute container images", "To schedule Pods", "To allocate IP addresses to nodes", "To collect application logs"], answer: 0, explanation: "A registry stores container images and makes them available to deployment systems." },
  { id: "k8s-pod", category: "Kubernetes", question: "What is the smallest deployable unit in Kubernetes?", options: ["Cluster", "Node", "Pod", "Service"], answer: 2, explanation: "A Pod is the smallest deployable Kubernetes unit and can contain one or more containers." },
  { id: "k8s-service", category: "Kubernetes", question: "What does a Kubernetes Service provide?", options: ["A stable network endpoint for accessing a set of Pods", "A replacement for a container image", "A Linux package manager", "A Dockerfile generator"], answer: 0, explanation: "A Service provides a stable way to reach matching Pods as they are replaced." },
  { id: "k8s-deployment", category: "Kubernetes", question: "What does a Kubernetes Deployment manage?", options: ["The desired number and rollout of Pods", "Azure billing accounts", "Docker registry credentials", "DNS zones only"], answer: 0, explanation: "A Deployment maintains a desired replica count and manages application rollouts." },
  { id: "k8s-readiness", category: "Kubernetes", question: "What happens when a readiness probe fails?", options: ["The container is always restarted immediately", "The Pod is removed from Service traffic until it is ready", "The Deployment is deleted", "The node is drained"], answer: 1, explanation: "A failed readiness probe marks the Pod unready so Services stop sending it traffic." },
  { id: "k8s-liveness", category: "Kubernetes", question: "What is the purpose of a liveness probe?", options: ["To determine whether a container should be restarted", "To assign a public IP to a Service", "To scale a database", "To build an image"], answer: 0, explanation: "A failed liveness probe can cause Kubernetes to restart an unhealthy container." }
];

const pool = new Pool({
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
  max: 10
});
pool.on("error", (error) => console.error("Unexpected PostgreSQL pool error:", error.message));
let schemaReady = false;

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS quiz_attempts (
    id BIGSERIAL PRIMARY KEY,
    attempt_id UUID NOT NULL UNIQUE,
    learner_id UUID NOT NULL,
    quiz_id TEXT NOT NULL,
    score SMALLINT NOT NULL CHECK (score >= 0),
    total_questions SMALLINT NOT NULL CHECK (total_questions > 0),
    percentage NUMERIC(5, 2) NOT NULL CHECK (percentage >= 0 AND percentage <= 100),
    duration_seconds INTEGER NOT NULL CHECK (duration_seconds >= 0),
    answers JSONB NOT NULL,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS quiz_attempts_learner_submitted_idx
    ON quiz_attempts (learner_id, submitted_at DESC);
`;

function publicQuestions() {
  return QUESTIONS.map(({ answer, explanation, ...question }) => question);
}

function isUuid(value) {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function scoreAnswers(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Request body must be a JSON object.");
  }
  if (!isUuid(payload.attemptId) || !isUuid(payload.learnerId)) {
    throw new Error("Attempt and learner IDs must be valid UUIDs.");
  }
  if (payload.quizId !== QUIZ_ID) throw new Error("Unknown quiz.");
  if (!payload.answers || typeof payload.answers !== "object" || Array.isArray(payload.answers)) {
    throw new Error("Answers must be an object.");
  }
  if (Object.keys(payload.answers).length !== QUESTIONS.length ||
      QUESTIONS.some((question) => !Object.hasOwn(payload.answers, question.id))) {
    throw new Error("Answer every question before submitting.");
  }
  for (const question of QUESTIONS) {
    const answer = payload.answers[question.id];
    if (!Number.isInteger(answer) || answer < 0 || answer >= question.options.length) {
      throw new Error(`Invalid answer for ${question.id}.`);
    }
  }
  if (!Number.isInteger(payload.durationSeconds) || payload.durationSeconds < 0 || payload.durationSeconds > 86400) {
    throw new Error("Duration must be an integer between 0 and 86400 seconds.");
  }

  const score = QUESTIONS.reduce(
    (total, question) => total + Number(payload.answers[question.id] === question.answer),
    0
  );
  return {
    score,
    totalQuestions: QUESTIONS.length,
    percentage: Number(((score / QUESTIONS.length) * 100).toFixed(2))
  };
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(JSON.stringify(payload));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    let tooLarge = false;
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      if (tooLarge) return;
      body += chunk;
      if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
        tooLarge = true;
        body = "";
        reject(Object.assign(new Error("Request body is too large."), { statusCode: 413 }));
        request.resume();
      }
    });
    request.on("end", () => {
      if (tooLarge) return;
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(Object.assign(new Error("Request body must contain valid JSON."), { statusCode: 400 }));
      }
    });
    request.on("error", reject);
  });
}

async function handleApi(request, response, url) {
  if (url.pathname === "/api/health/live" && request.method === "GET") {
    sendJson(response, 200, { status: "alive" });
    return;
  }
  if (url.pathname === "/api/health/ready" && request.method === "GET") {
    if (!schemaReady) {
      sendJson(response, 503, { status: "not_ready" });
      return;
    }
    try {
      await pool.query("SELECT 1");
      sendJson(response, 200, { status: "ready" });
    } catch (error) {
      console.error("Readiness check failed:", error.message);
      sendJson(response, 503, { status: "not_ready" });
    }
    return;
  }
  if (url.pathname === "/api/questions" && request.method === "GET") {
    sendJson(response, 200, { quizId: QUIZ_ID, questions: publicQuestions() });
    return;
  }
  if (url.pathname === "/api/attempts" && request.method === "POST") {
    let payload;
    let result;
    try {
      payload = await readJson(request);
      result = scoreAnswers(payload);
    } catch (error) {
      const statusCode = error.statusCode || 400;
      if (!response.destroyed && !response.headersSent) {
        sendJson(response, statusCode, { error: error.message || "Invalid request body." });
      }
      return;
    }
    try {
      const saved = await pool.query(
        `INSERT INTO quiz_attempts
          (attempt_id, learner_id, quiz_id, score, total_questions, percentage, duration_seconds, answers)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
         RETURNING attempt_id, learner_id, quiz_id, score, total_questions, percentage,
                   duration_seconds, submitted_at`,
        [
          payload.attemptId, payload.learnerId, QUIZ_ID, result.score, result.totalQuestions,
          result.percentage, payload.durationSeconds, JSON.stringify(payload.answers)
        ]
      );
      const attempt = saved.rows[0];
      sendJson(response, 201, {
        attemptId: attempt.attempt_id,
        score: attempt.score,
        totalQuestions: attempt.total_questions,
        percentage: Number(attempt.percentage),
        durationSeconds: attempt.duration_seconds,
        submittedAt: attempt.submitted_at
      });
    } catch (error) {
      if (error.code === "23505") {
        sendJson(response, 409, { error: "This attempt was already submitted." });
      } else {
        console.error("Could not save quiz attempt:", error.message);
        sendJson(response, 503, { error: "Attempt storage is temporarily unavailable." });
      }
    }
    return;
  }
  if (url.pathname === "/api/attempts" && request.method === "GET") {
    const learnerId = url.searchParams.get("learnerId");
    if (!isUuid(learnerId)) {
      sendJson(response, 400, { error: "A valid learnerId UUID is required." });
      return;
    }
    const requestedLimit = Number(url.searchParams.get("limit") || 50);
    if (!Number.isInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > 100) {
      sendJson(response, 400, { error: "Limit must be between 1 and 100." });
      return;
    }
    try {
      const result = await pool.query(
        `SELECT attempt_id, quiz_id, score, total_questions, percentage, duration_seconds, submitted_at
         FROM quiz_attempts
         WHERE learner_id = $1
         ORDER BY submitted_at DESC
         LIMIT $2`,
        [learnerId, requestedLimit]
      );
      sendJson(response, 200, {
        attempts: result.rows.map((attempt) => ({
          attemptId: attempt.attempt_id,
          quizId: attempt.quiz_id,
          score: attempt.score,
          totalQuestions: attempt.total_questions,
          percentage: Number(attempt.percentage),
          durationSeconds: attempt.duration_seconds,
          submittedAt: attempt.submitted_at
        }))
      });
    } catch (error) {
      console.error("Could not load quiz attempts:", error.message);
      sendJson(response, 503, { error: "Attempt history is temporarily unavailable." });
    }
    return;
  }
  sendJson(response, 404, { error: "API endpoint not found." });
}

function serveStatic(request, response, url) {
  const filename = new Map([
    ["/", "index.html"],
    ["/index.html", "index.html"],
    ["/styles.css", "styles.css"],
    ["/app.js", "app.js"]
  ]).get(url.pathname);
  if (!filename) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }
  const filePath = path.join(PUBLIC_DIR, filename);
  fs.readFile(filePath, (error, content) => {
    if (error) {
      console.error(`Could not read static asset ${filename}:`, error.message);
      response.writeHead(500);
      response.end("Unable to read requested file");
      return;
    }
    const contentType = {
      ".css": "text/css; charset=utf-8",
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript; charset=utf-8"
    }[path.extname(filePath)];
    response.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": "no-cache",
      "Content-Security-Policy": "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'self'",
      "Referrer-Policy": "same-origin",
      "X-Content-Type-Options": "nosniff"
    });
    response.end(request.method === "HEAD" ? undefined : content);
  });
}

const server = http.createServer((request, response) => {
  let url;
  try {
    url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  } catch {
    sendJson(response, 400, { error: "Invalid request URL." });
    return;
  }
  if (url.pathname.startsWith("/api/")) {
    handleApi(request, response, url).catch((error) => {
      console.error("Unhandled API error:", error.message);
      if (!response.headersSent) sendJson(response, 500, { error: "Unexpected server error." });
    });
    return;
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" });
    response.end();
    return;
  }
  serveStatic(request, response, url);
});

function initializeDatabase() {
  pool.query(SCHEMA_SQL).then(() => {
    schemaReady = true;
    console.log("PostgreSQL schema is ready");
  }).catch((error) => {
    schemaReady = false;
    console.error("Database initialization failed; retrying in 5 seconds:", error.message);
    setTimeout(initializeDatabase, 5000).unref();
  });
}

function start() {
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Cloud Skills MCQ Lab listening on port ${PORT}`);
    initializeDatabase();
  });
}

if (require.main === module) {
  start();
}

module.exports = { QUESTIONS, QUIZ_ID, publicQuestions, scoreAnswers, isUuid };
