# Azure MCQ Exam App – GitHub Actions, ACR and AKS Lab

A hands-on cloud-native project used to learn the end-to-end container and Kubernetes workflow without requiring Docker Desktop on the developer laptop.

The application is a cloud-learning quiz with separate Home, Practice, Attempts and Study Helper pages. A Node.js API scores submissions, stores anonymous attempt history in PostgreSQL, and serves the browser app. GitHub Actions builds the Docker image and pushes it to Azure Container Registry (ACR); Azure Kubernetes Service (AKS) runs the app and database.

<img width="1344" height="756" alt="image" src="https://github.com/user-attachments/assets/c34ad435-780b-46e2-88cf-5fe87d8b7c81" />

---

## 1. Project objectives

- Build a simple MCQ exam website.
- Practise 15 Azure, Docker and Kubernetes questions across multiple pages.
- Save server-scored results and review recent attempts.
- Use an offline study helper limited to curated cloud-learning topics.
- Store application source code and Kubernetes manifests in GitHub.
- Build a Docker image without a local Docker Engine.
- Authenticate GitHub Actions to Azure using OpenID Connect (OIDC) federation.
- Push the image to Azure Container Registry.
- Deploy the image to Azure Kubernetes Service.
- Expose the application through a Kubernetes `LoadBalancer` Service.
- Practise Kubernetes scheduling, resource requests/limits, scaling and troubleshooting.
- Continue with Prometheus/Grafana monitoring and observability.

## 2. High-level architecture

```mermaid
flowchart LR
    %% ===== Styling (High-contrast for GitHub Light & Dark modes) =====
    classDef dev fill:#e8f0fe,stroke:#1a73e8,stroke-width:1.5px,color:#0d2b5c;
    classDef github fill:#f3e8fd,stroke:#7e22ce,stroke-width:1.5px,color:#3b0764;
    classDef auth fill:#fef3c7,stroke:#d97706,stroke-width:1.5px,stroke-dasharray: 4 3,color:#78350f;
    classDef acr fill:#ccfbf1,stroke:#0d9488,stroke-width:1.5px,color:#115e59;
    classDef aks fill:#dbeafe,stroke:#0284c7,stroke-width:1.5px,color:#0c4a6e;
    classDef pod fill:#dcfce7,stroke:#16a34a,stroke-width:1.5px,color:#14532d;
    classDef net fill:#e0e7ff,stroke:#4f46e5,stroke-width:1.5px,color:#1e1b4b;
    classDef obs fill:#fce7f3,stroke:#be185d,stroke-width:1.5px,stroke-dasharray: 4 3,color:#831843;

    %% ===== 1. Source & CI =====
    subgraph SG_DEV["1. Local & Source"]
        direction TB
        VSC["VS Code<br/>HTML / CSS / JS + Node.js API<br/><i>(No local Docker Desktop)</i>"]:::dev
        REPO["GitHub Repository<br/><b>Azure-project-AKS</b><br/>Branch: <code>main</code> | <code>k8s/</code>"]:::github
        VSC -->|Upload / Commit| REPO
    end

    subgraph SG_CI["2. CI Pipeline (GitHub-Hosted)"]
        direction TB
        GHA["GitHub Actions<br/><code>build-push-acr.yml</code><br/>Docker Buildx"]:::github
        ENTRA["Microsoft Entra ID<br/>App Reg: <code>github-acr-mcq-lab</code><br/><i>OIDC Federation (No Secrets)</i>"]:::auth
        GHA -.->|"1. OIDC Token Exchange<br/>(github-main-acr)"| ENTRA
        ENTRA -.->|"2. Short-lived Azure Token<br/>Role: <b>AcrPush</b>"| GHA
    end

    REPO -->|Push to main /<br/>manual trigger| GHA

    %% ===== 3. Registry =====
    subgraph SG_ACR["3. Container Registry (rg-webapp-lab)"]
        direction TB
        ACR["Azure Container Registry<br/><b>acrmcqlab1.azurecr.io</b><br/>Basic SKU | Central India<br/><i>Admin User: Disabled</i>"]:::acr
        IMG[("Image: <code>mcq-exam-app</code><br/>Tags: <code>:latest</code> &amp; <code>:&lt;sha&gt;</code>")]:::acr
        ACR --- IMG
    end

    GHA ==>|"<b>AcrPush</b><br/>(Temporary ACR Token)"| ACR

    %% ===== 4. AKS Cluster =====
    subgraph SG_AKS["4. AKS Cluster: aks-mcq-lab (South India | Free Tier)"]
        direction TB
        MI["AKS Kubelet Managed Identity<br/>Role: <b>AcrPull</b>"]:::auth

        subgraph SG_NS["Namespace: mcq-lab"]
            direction TB
            DEP["Deployment: <b>mcq-web</b><br/>Replicas: 3 | Readiness + liveness probes<br/>Node.js API :3000"]:::aks

            subgraph SG_NODES["Node Pool: agentpool (2 × Standard_DS2_v2, Ubuntu)"]
                direction LR
                P1["<b>MCQ Pod 1</b><br/>Node.js :3000"]:::pod
                P2["<b>MCQ Pod 2</b><br/>Node.js :3000"]:::pod
                P3["<b>MCQ Pod 3</b><br/>Node.js :3000"]:::pod
            end

            SVC["Service: <b>mcq-web-lb</b><br/>Type: LoadBalancer | TCP :80"]:::net
            DBSVC["Service: <b>mcq-db</b><br/>ClusterIP | TCP :5432"]:::net
            DB["StatefulSet: PostgreSQL 16<br/>PersistentVolumeClaim: 5Gi"]:::aks

            DEP --> P1
            DEP --> P2
            DEP --> P3
            P1 --> SVC
            P2 --> SVC
            P3 --> SVC
            P1 --> DBSVC
            P2 --> DBSVC
            P3 --> DBSVC
            DBSVC --> DB
        end

        subgraph SG_OBS["kube-system / Next Phase: Observability"]
            direction LR
            PROM["Prometheus<br/><code>ama-metrics</code>"]:::obs
            LOGS["Logs<br/><code>ama-logs</code>"]:::obs
            GRAF["Grafana<br/><i>(Self-Managed)</i>"]:::obs
            PROM -.-> GRAF
        end
    end

    %% Manual Deploy via Cloud Shell
    CS["Azure Cloud Shell (Bash)<br/><code>kubectl apply -f k8s/</code>"]:::dev
    REPO -.->|git clone| CS
    CS -.->|Manual CD| DEP

    %% ACR Pull Path
    MI -.->|Authenticates| ACR
    ACR ==>|"<b>AcrPull</b><br/>(az aks check-acr verified)"| DEP

    %% ===== 5. User Access =====
    USER(["User Browser<br/><code>http://&lt;EXTERNAL-IP&gt;:80</code>"]):::net
    SVC ==> USER
```

### Main resource names

| Resource | Name / value | Notes |
|---|---|---|
| GitHub owner | `Shivam111199` | Personal GitHub account |
| GitHub repository | `Azure-project-AKS` | Application and deployment source |
| ACR | `acrmcqlab1` | Basic SKU; Central India was selected |
| ACR login server | `acrmcqlab1.azurecr.io` | Registry endpoint |
| ACR repository | `mcq-exam-app` | Container image repository |
| Image tag | `latest` | A commit-SHA tag is also pushed |
| AKS cluster | `aks-mcq-lab` | Region selected in the Azure Portal based on node-pool availability |
| Kubernetes namespace | `mcq-lab` | Isolated namespace for the application |
| Kubernetes Deployment | `mcq-web` | Desired replica count: 3 |
| Kubernetes Service | `mcq-web-lb` | Type: `LoadBalancer`, TCP port 80 |
| Application container port | `3000` | Node.js app and API |
| Database | `mcq-db` | PostgreSQL StatefulSet with a 5 GiB PVC |

**Resource group note:** The ACR was created in `rg-webapp-lab`. The AKS cluster's resource group should be taken from the AKS Overview page in the Azure Portal. AKS also creates a separate managed resource group for its infrastructure; do not confuse the two.

---

## 3. Application files

The repository contains the following project files:

```text
Azure-project-AKS/
│
├── index.html                 # Home, quiz, history and helper pages
├── styles.css                 # Application styling
├── app.js                     # Quiz navigation, history and study helper
├── server.js                  # Node.js API, server-side scoring and static hosting
├── server.test.js             # Score and request validation tests
├── package.json               # Node.js application dependencies
├── package-lock.json          # Locked dependency versions
├── Dockerfile                 # Node.js container image instructions
├── .dockerignore              # Files excluded from Docker build context
│
├── k8s/
│   ├── namespace.yaml          # Creates namespace mcq-lab
│   ├── deployment.yaml         # Deploys three application replicas
│   ├── service.yaml            # Exposes the Pods through LoadBalancer
│   └── database.yaml           # PostgreSQL Service, StatefulSet and PVC
│
└── .github/
    └── workflows/
        └── build-push-acr.yml  # Builds and pushes image to ACR
```

### Run the application locally

Run PostgreSQL locally, create a database user with permission to create tables in the `public` schema, and provide its connection settings through the standard `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` and `PGPASSWORD` environment variables. Then run:

```bash
npm ci
npm test
npm start
```

Open `http://localhost:3000`. The API creates the `quiz_attempts` table on startup.

### Dockerfile purpose

The Dockerfile uses Node.js 22 Alpine, installs the locked production dependencies, runs as the unprivileged `node` user and listens on port 3000.

```dockerfile
FROM node:22-alpine
...
EXPOSE 3000
CMD ["node", "server.js"]
```

### Attempt data and helper restrictions

The PostgreSQL `quiz_attempts` table stores an attempt UUID, a browser-generated anonymous learner UUID, quiz ID, server-calculated score, total questions, percentage, duration, selected answers and submission time. The learner ID stays in that browser's local storage; clearing it starts a new history. There is no account or authentication, so this lab should not store personally identifiable or sensitive information and is not an exam-integrity system. The web app connects using the restricted `mcq_app` database role; the PostgreSQL bootstrap password is not given to the app.

The Study Helper is a local, fixed-response learning aid; it does not call a third-party AI service or save questions. It only covers a short allowlist of Azure, Docker and Kubernetes fundamentals, refuses credential/personal-data requests, and caps each page session at five questions per minute (a client-side limit, not a security boundary).

The in-cluster PostgreSQL StatefulSet is a single-instance learning setup, not a highly available production database. Use a managed database service and proper backup/restore, authentication and network controls for production.

---

## 4. Upload the project to GitHub using the web UI

The project files were uploaded individually through GitHub's repository interface because local Docker tooling was unavailable and the source was being maintained in VS Code.

1. Open the GitHub repository `Shivam111199/Azure-project-AKS`.
2. Use **Add file → Upload files** (or **Create new file** for individual files).
3. Upload the extracted project files and preserve the folder structure, especially `k8s/` and `.github/workflows/`.
4. Commit the files to the `main` branch (or the repository's configured default branch).
5. Confirm that `Dockerfile`, `index.html`, `styles.css`, `app.js`, `k8s/` and `.github/workflows/` are present in the repository root.

Do not upload a ZIP as a substitute for the extracted project files. GitHub Actions needs the actual source tree and Dockerfile.

---

## 5. Create Azure Container Registry (ACR)

ACR is the private registry used to store the built application image. It replaces Docker Hub in this Azure-focused version of the project.

Azure Portal steps:

1. Search for **Container registries**.
2. Select **Create**.
3. Choose the personal Azure subscription.
4. Select resource group `rg-webapp-lab`.
5. Registry name: `acrmcqlab1`.
6. Region: Central India.
7. SKU: Basic.
8. Keep the registry's admin user disabled; the pipeline uses Entra ID/OIDC authentication.
9. Review the pricing estimate and create the registry.
10. Confirm the provisioning state is **Succeeded**.

Registry endpoint:

```text
acrmcqlab1.azurecr.io
```

The image path used by AKS is:

```text
acrmcqlab1.azurecr.io/mcq-exam-app:latest
```

> ACR Basic is a paid resource. Stopping AKS does not stop the ACR charge. Review Azure Cost Management when the registry is not needed.

---

## 6. Configure GitHub-to-Azure authentication using OIDC

GitHub Actions needs permission to push images to ACR. The pipeline uses workload identity federation (OIDC), avoiding a long-lived Azure client secret.

### 6.1 Create an App Registration

Azure Portal → **Microsoft Entra ID → App registrations → New registration**.

| Field | Selected value |
|---|---|
| Name | `github-acr-mcq-lab` |
| Supported account type | Single tenant only – Default Directory |
| Redirect URI | Blank |

The App Registration was created in the Default Directory associated with the personal Azure subscription containing `acrmcqlab1`.

From its Overview page, record:

- Application (client) ID
- Directory (tenant) ID

Also record the subscription ID from **Subscriptions → Azure subscription 1 → Overview**.

Do not place these values in source code or commit them to GitHub.

### 6.2 Add a federated credential

App Registration → **Certificates & secrets → Federated credentials → Add credential**.

Select **GitHub Actions deploying Azure resources** and enter:

| Field | Value |
|---|---|
| Organization / owner | `Shivam111199` |
| Repository | `Azure-project-AKS` |
| Entity type | Branch |
| Branch | `main` (must match the workflow trigger branch) |
| Credential name | `github-main-acr` |

Save the federated credential. It establishes trust for GitHub Actions tokens issued for the specified repository and branch.

### 6.3 Assign ACR push permission

Azure Portal → **Container registries → acrmcqlab1 → Access Control (IAM) → Add role assignment**.

1. Select the `AcrPush` role when the registry uses the registry-level RBAC permission mode.
2. Select the member type **User, group, or service principal**.
3. Search for and select the App Registration / service principal `github-acr-mcq-lab`.
4. Review the role, member and scope.
5. Assign the role at the **acrmcqlab1 registry scope**, not at subscription scope.
6. Confirm the assignment under **Role assignments**.

If the registry is configured for **RBAC + ABAC Repository Permissions**, use the appropriate repository writer role and repository condition instead of assuming `AcrPush` is the correct role. The role must permit push operations to the intended repository.

---

## 7. Add GitHub Actions repository secrets

GitHub repository → **Settings → Secrets and variables → Actions → New repository secret**.

Create these three repository secrets:

| Secret name | Value source |
|---|---|
| `AZURE_CLIENT_ID` | App Registration Application (client) ID |
| `AZURE_TENANT_ID` | Microsoft Entra Directory (tenant) ID |
| `AZURE_SUBSCRIPTION_ID` | Personal Azure subscription ID |

Save each secret. GitHub will not display the stored value again.

Never paste secret values into workflow files, commits, screenshots or chat messages.

---

## 8. GitHub Actions – build and push the image to ACR

Workflow path:

```text
.github/workflows/build-push-acr.yml
```

The workflow is configured to run when code is pushed to `main` and can also be started manually with `workflow_dispatch`.

Pipeline stages:

1. **Checkout repository** – downloads the source code to the GitHub-hosted runner.
2. **Azure Login** – authenticates to Microsoft Entra ID using OIDC and the three GitHub secrets.
3. **Get ACR access token** – obtains a temporary ACR token using Azure CLI.
4. **Docker login** – authenticates the hosted runner to `acrmcqlab1.azurecr.io` using the temporary token.
5. **Set up Buildx** – prepares the Docker image build engine.
6. **Build and push** – builds from the repository-root `Dockerfile` and pushes two tags.

Image tags:

```text
acrmcqlab1.azurecr.io/mcq-exam-app:latest
acrmcqlab1.azurecr.io/mcq-exam-app:<git-commit-sha>
```

### Run and verify the pipeline

1. Commit or push the workflow file to `main`.
2. Open the repository's **Actions** tab.
3. Open the workflow run named **Build and Push MCQ App to Azure Container Registry**.
4. Confirm that checkout, Azure login, ACR login, Buildx setup and build/push steps succeed.
5. In Azure Portal, open **Container registries → acrmcqlab1 → Repositories**.
6. Confirm that repository `mcq-exam-app` and its tags are visible.

The successful build was verified by the presence of the `mcq-exam-app` repository in ACR.

> The image was built on a GitHub-hosted runner. Docker Desktop and Docker Engine were not required on the local laptop. Docker Hub was not part of this pipeline.

---

## 9. Create the AKS cluster

Azure Portal → **Kubernetes services → Create → Kubernetes cluster**.

The cluster was created for the MCQ lab and configured to integrate with ACR.

| Setting | Value / decision |
|---|---|
| Cluster name | `aks-mcq-lab` |
| Subscription | Personal Azure subscription (`Azure subscription 1`) |
| Resource group | Use the actual cluster resource group shown on AKS Overview |
| Region | South India was selected when the required node-pool size was unavailable in Central India; confirm the final region in AKS Overview |
| Preset / tier | Dev/Test; Free management tier |
| Node pool | One system node initially |
| Initial node VM size | `Standard_DS2_v2` |
| Initial node count | 1 |
| OS | Ubuntu Linux |
| Identity | Managed identity |
| Kubernetes RBAC | Enabled |
| ACR integration | Selected `acrmcqlab1` during cluster creation |

The AKS Free management tier does **not** make worker-node VMs, disks, public IPs or load-balancing resources free. Always review the cost estimate before creating or scaling AKS.

### 9.1 Connect to AKS from Azure Cloud Shell

Azure Portal → open **Cloud Shell** → select **Bash**.

Use the actual AKS resource group from the cluster Overview page:

```bash
az account show --output table

az aks get-credentials \
  --resource-group <AKS_RESOURCE_GROUP> \
  --name aks-mcq-lab \
  --overwrite-existing

kubectl get nodes -o wide
```

The node was confirmed in `Ready` state.

### 9.2 Verify ACR pull access

```bash
az aks check-acr \
  --resource-group <AKS_RESOURCE_GROUP> \
  --name aks-mcq-lab \
  --acr acrmcqlab1.azurecr.io
```

The ACR connectivity check succeeded. The intended identity arrangement is:

| Identity | Permission | Purpose |
|---|---|---|
| GitHub App / service principal | ACR push permission | Push image to ACR |
| AKS kubelet managed identity | ACR pull permission | Pull image from ACR |

When ACR integration is selected during AKS creation, Azure can configure the required pull permission. Verify the role assignment if image pulls fail. For ABAC-enabled registries, use the appropriate repository reader role and conditions.

---

## 10. Deploy the application to AKS

The Kubernetes manifests are stored in the `k8s/` folder.

### 10.1 Update the image in `k8s/deployment.yaml`

The original starter manifest referenced Docker Hub. It was changed to the ACR image:

```yaml
image: acrmcqlab1.azurecr.io/mcq-exam-app:latest
```

The Deployment uses three replicas and exposes container port 3000. The readiness probe checks `/api/health/ready` (including database connectivity), while the liveness probe checks `/api/health/live` independently. A startup probe allows time for PostgreSQL to become available.

Current application resource settings:

```yaml
resources:
  requests:
    cpu: 100m
    memory: 128Mi
  limits:
    cpu: 500m
    memory: 256Mi
```

### 10.2 Get the project files in Cloud Shell

The repository was cloned in Azure Cloud Shell:

```bash
git clone https://github.com/Shivam111199/Azure-project-AKS.git
cd Azure-project-AKS
```

If the repository is private, use an approved authenticated Git method. Do not put a personal access token directly in the clone URL or shell history.

Check the files and image reference:

```bash
ls -la
ls -la k8s/
grep "image:" k8s/deployment.yaml
```

### 10.3 Create the database credential Secret and database

```bash
kubectl apply -f k8s/namespace.yaml

read -s -p "PostgreSQL admin password: " DB_ADMIN_PASSWORD; echo
read -s -p "Application database password: " APP_DB_PASSWORD; echo
kubectl create secret generic mcq-db-credentials \
  --namespace mcq-lab \
  --from-literal=POSTGRES_DB=mcq_lab \
  --from-literal=POSTGRES_USER=postgres \
  --from-literal=POSTGRES_PASSWORD="$DB_ADMIN_PASSWORD" \
  --from-literal=MCQ_APP_PASSWORD="$APP_DB_PASSWORD"
unset DB_ADMIN_PASSWORD APP_DB_PASSWORD

kubectl apply -f k8s/database.yaml
kubectl rollout status statefulset/mcq-db -n mcq-lab
```

The two passwords are entered interactively and are not stored in the repository. The database init script uses the admin credential only during first-time database initialization, then the app uses the restricted `mcq_app` role. The initialization script runs only when the PostgreSQL data directory is empty. Keep the Secret private and rotate it using your cluster's normal secret-management process.

### 10.4 Apply the application and Service

```bash
kubectl apply -f k8s/deployment.yaml
kubectl get deployments -n mcq-lab
kubectl get pods -n mcq-lab -o wide
kubectl apply -f k8s/service.yaml
kubectl get services -n mcq-lab
```

The namespace is `mcq-lab`; the Deployment is `mcq-web` with three desired replicas. The `mcq-db` Service is internal to the cluster; only the web Service is exposed externally.

Check the application rollout and probes:

```bash
kubectl rollout status deployment/mcq-web -n mcq-lab
kubectl get service mcq-web-lb -n mcq-lab --watch
```

When the `EXTERNAL-IP` changes from `<pending>` to an IP address, open:

```text
http://<EXTERNAL-IP>
```

The MCQ application was successfully accessed through the AKS Service's external IP.

The LoadBalancer Service listens on port 80 and targets the application container's named `http` port (3000).

> A Kubernetes `LoadBalancer` Service can provision Azure load-balancing and Public IP resources. These resources can incur charges. The Service was used for testing and should be recreated from `k8s/service.yaml` when the lab resumes if it was removed during cost cleanup.

---


# 13. AKS Observability – Azure Monitor, Prometheus and Grafana

## 13.1 Overview

We enabled Azure monitoring capabilities for our AKS cluster to monitor Kubernetes infrastructure, nodes, Pods, containers, application performance and network activity.

Instead of deploying and maintaining a separate Prometheus server inside AKS, we are using Azure Monitor Managed Prometheus.

Azure provides managed metrics collection agents, Prometheus-compatible metrics storage and integration with Grafana dashboards.
<img width="1344" height="756" alt="image" src="https://github.com/user-attachments/assets/c28757fc-5643-4853-b08a-41076b0266e0" />

### Monitoring components

| Component | Responsibility |
|---|---|
| Azure Monitor | Central monitoring platform for Azure resources and applications |
| Container Insights | AKS cluster, node, Pod and container monitoring |
| Managed Prometheus | Prometheus-compatible metrics collection and storage |
| Azure Monitor Workspace | Stores managed Prometheus metrics |
| Log Analytics Workspace | Stores and queries collected logs and events |
| Grafana | Visualizes metrics and logs through dashboards |

---

## 13.2 Enable Monitoring During AKS Creation

During AKS cluster provisioning, we enabled the Azure monitoring integration and associated the monitoring workspace with our cluster.

The monitoring configuration includes:

- Azure Monitor Managed Prometheus integration.
- Azure Monitor Workspace association.
- Log Analytics Workspace for container log collection.
- AKS monitoring through Container Insights.

The AKS cluster is:

| Setting | Value |
|---|---|
| Cluster Name | aks-mcq-lab |
| Region | South India |
| Node Count | 2 |
| Container Monitoring | Azure Monitor |
| Metrics Collection | Managed Prometheus |
| Grafana | Azure Portal Grafana visualization experience |

Note: The Azure Portal monitoring experience is accessed through AKS Monitor (Insights) and Grafana-based dashboards. We did not deploy a separate Grafana Pod inside AKS.

---

## 13.3 Prometheus Metrics Collection Architecture

In a traditional self-managed Prometheus setup, we generally deploy:

- Prometheus Server
- Node Exporter
- Kube-State-Metrics
- cAdvisor or Kubelet metrics scraping
- Prometheus scrape configuration
- Grafana

In our Azure Managed Prometheus setup, Azure provides the metrics collection agents and managed backend.

### Metrics collection flow

AKS Metrics Sources

- Kube-State-Metrics
- Kubelet
- cAdvisor
- Node Exporter
- Supported custom application targets

        |
        v

Azure Monitor Agent – ama-metrics

        |
        v

Azure Monitor Workspace

        |
        v

Grafana – Prometheus Data Source

        |
        v

Dashboards and Metrics Visualization

Azure manages the Prometheus-compatible metrics storage and query backend. We do not need to maintain a separate Prometheus Server and its TSDB inside our AKS cluster.

---

## 13.4 Azure Monitor Metrics Collector Components

After enabling Managed Prometheus, the following monitoring components were found inside the kube-system namespace.

Verification command:

```bash
kubectl get pods -n kube-system | grep -E 'ama-metrics|ama-logs'
```

### Observed components

| Component | Kubernetes Resource | Running Instances | Responsibility |
|---|---|---:|---|
| ama-metrics | Deployment | 2 | Prometheus metrics collection |
| ama-metrics-node | DaemonSet | 2 | Node-level metrics collection |
| ama-metrics-ksm | Deployment | 1 | Kubernetes object-state metrics |
| ama-metrics-operator-targets | Deployment | 1 | Scrape target configuration and management |

### A. ama-metrics

The main managed Prometheus collection deployment.

Responsibilities:

- Collects configured Prometheus targets.
- Scrapes cluster-level metrics.
- Collects metrics exposed by Kube-State-Metrics.
- Supports configured custom scrape targets.
- Forwards metrics to Azure Monitor Workspace.

### B. ama-metrics-node

Deployed as a DaemonSet.

One collector Pod runs on each Linux worker node.

It collects node-level metrics from supported endpoints, including:

- Kubelet
- cAdvisor
- Node Exporter

Examples of collected metrics:

- Node CPU usage
- Node memory usage
- Disk utilization
- Container CPU usage
- Container memory usage
- Container network traffic

### C. ama-metrics-ksm

Responsible for Kubernetes object-state metrics exposed through Kube-State-Metrics.

Examples:

- Pod status
- Deployment replicas
- Container restart counts
- Node readiness
- Namespace information

### D. ama-metrics-operator-targets

Responsible for processing and managing supported Prometheus scrape target configurations.

It supports custom monitoring configurations such as ServiceMonitor and PodMonitor resources.

It is not the primary metrics scraper.

---

## 13.5 Understanding Metrics Sources

| Metrics Source | Information Collected |
|---|---|
| Kube-State-Metrics | Kubernetes object states and resource status |
| Kubelet | Node and Pod runtime information |
| cAdvisor | Container CPU, memory, filesystem and network metrics |
| Node Exporter | Linux operating system metrics |
| Custom Exporters | Application-specific or infrastructure-specific metrics |

### Important distinction

Kube-State-Metrics tells us the state of Kubernetes objects.

cAdvisor provides container resource usage.

Node Exporter provides operating-system-level metrics.

Kubelet exposes node and Pod runtime information.

Azure Monitor Agent collects supported metrics from these targets and forwards them to the managed Prometheus backend.

Not every available metric is necessarily ingested. Actual collection depends on the enabled scrape targets and metrics collection profile.

---

## 13.6 Log Collection – Azure Monitor Agent

Apart from metrics, we also enabled Azure Monitor log collection.

Verification commands:

```bash
kubectl get pods -n kube-system | grep ama-logs
```

```bash
kubectl get daemonsets,deployments -n kube-system | grep ama-logs
```

### Observed components

| Component | Kubernetes Resource | Responsibility |
|---|---|---|
| ama-logs | DaemonSet | Node-level container log collection |
| ama-logs-rs | Deployment | Cluster-level log collection |

### Log collection flow

AKS Containers and Kubernetes Events

        |
        v

Azure Monitor Agent – ama-logs

        |
        v

Log Analytics Workspace

        |
        v

KQL Queries / Azure Monitor / Grafana

Examples of log information:

- Container stdout and stderr
- Kubernetes events
- Container inventory
- Pod and workload information
- Configured system and control-plane logs

The exact log tables and collected categories depend on the configured Data Collection Rule.

---

## 13.7 Azure Monitor Workspaces

We have an Azure Monitor Workspace associated with our AKS cluster.

Its primary role in this architecture is storing managed Prometheus metrics.

Metrics collection and storage flow:

AKS Metrics Targets
        |
        v
ama-metrics
        |
        v
Azure Monitor Workspace
        |
        v
Prometheus-Compatible Query API
        |
        v
Grafana

The workspace acts as the managed metrics backend, so we do not need to maintain Prometheus TSDB storage within our own AKS nodes.

---

## 13.8 Grafana Integration and Data Sources

We access Grafana-based dashboards through:

Azure Portal → Kubernetes Services → aks-mcq-lab → Monitor (Insights)

We can also access Grafana-based dashboards through the Azure Monitor visualization experience.

No separate Grafana application Pods were found inside our AKS cluster.

### Observed Grafana Data Sources

The Grafana query editor displayed the following data sources:

| Data Source | Type | Purpose |
|---|---|---|
| Azure Monitor | Azure Monitor | Azure platform metrics and logs |
| defaultazuremonitorworkspace-cin | Prometheus | Queries Managed Prometheus metrics |
| Azure Data Explorer | Azure Data Explorer | Queries ADX data |
| TestData | Test Data | Testing dashboards |

The primary Prometheus data source is:

`defaultazuremonitorworkspace-cin`

We use this data source to query Kubernetes metrics through PromQL.

The Azure Monitor data source can be used for Azure resource metrics and Log Analytics queries, depending on its configuration and permissions.

---

## 13.9 Container Insights

Container Insights is available through:

Azure Portal → Kubernetes Services → aks-mcq-lab → Monitor (Insights)

It provides monitoring views for:

- Cluster overview
- Node health
- Controllers
- Containers
- Networking
- Kubernetes events
- Namespace resource utilization

Observed cluster information included:

- Two Ready nodes.
- Pod status distribution.
- Namespace CPU usage.
- Kubernetes events.
- Network traffic visualizations.

This provides an Azure Portal-based overview of AKS health without requiring us to build every visualization manually.

---

## 13.10 Verification Commands

### Check metrics collectors

```bash
kubectl get pods -n kube-system | grep ama-metrics
```

### Check log collectors

```bash
kubectl get pods -n kube-system | grep ama-logs
```

### Check monitoring DaemonSets and Deployments

```bash
kubectl get daemonsets,deployments -n kube-system | grep -E 'ama-metrics|ama-logs'
```

### Check all Kubernetes monitoring resources

```bash
kubectl get pods -n kube-system -o wide
```

### Check AKS node health

```bash
kubectl get nodes
```

### Explore Azure Managed Prometheus Agent

The managed metrics agent exposes a Prometheus-compatible agent interface.

Using an authorized and available port-forward connection, inspect:

```text
/config
/service-discovery
/targets
```

These endpoints help investigate:

- Loaded scrape configuration
- Discovered scrape targets
- Target health
- Last scrape information
- Scrape failures

---

## 13.11 Current Observability Architecture

```mermaid
flowchart LR
    %% ===== Styling (High-contrast for GitHub Light & Dark modes) =====
    classDef src fill:#e8f0fe,stroke:#1a73e8,stroke-width:1.5px,color:#0d2b5c;
    classDef metrics fill:#ccfbf1,stroke:#0d9488,stroke-width:1.5px,color:#115e59;
    classDef logs fill:#f3e8fd,stroke:#7e22ce,stroke-width:1.5px,color:#3b0764;
    classDef storeM fill:#ffedd5,stroke:#ea580c,stroke-width:1.5px,color:#7c2d12;
    classDef storeL fill:#dbeafe,stroke:#0284c7,stroke-width:1.5px,color:#0c4a6e;
    classDef viz fill:#dcfce7,stroke:#16a34a,stroke-width:1.5px,color:#14532d;
    classDef next fill:#fce7f3,stroke:#be185d,stroke-width:1.5px,stroke-dasharray: 4 3,color:#831843;

    %% ===== 1. Sources =====
    subgraph SG_SRC["1. AKS Sources (aks-mcq-lab | 2 Nodes)"]
        direction TB
        KSM["Kube-State-Metrics<br/><i>(Object states)</i>"]:::src
        NODE["Kubelet / cAdvisor /<br/>Node Exporter<br/><i>(Node &amp; container usage)</i>"]:::src
        LOGSRC["Container stdout/stderr<br/>K8s Events &amp; Inventory"]:::src
    end

    %% ===== 2. Collectors =====
    subgraph SG_COL["2. Collectors (kube-system)"]
        direction TB
        subgraph SG_AM["Managed Prometheus Agents"]
            direction TB
            AM1["<code>ama-metrics</code><br/>Deployment × 2"]:::metrics
            AMN["<code>ama-metrics-node</code><br/>DaemonSet × 2"]:::metrics
            AMK["<code>ama-metrics-ksm</code><br/>Deployment × 1"]:::metrics
            AMO["<code>ama-metrics-operator-targets</code><br/>Deployment × 1 <i>(CRDs)</i>"]:::metrics
        end
        subgraph SG_AL["Log Agents"]
            direction TB
            AL1["<code>ama-logs</code> (DaemonSet)<br/><code>ama-logs-rs</code> (Deployment)"]:::logs
        end
    end

    KSM --> AMK --> AM1
    NODE --> AMN
    AMO -.->|Configures targets| AM1
    LOGSRC --> AL1

    %% ===== 3. Managed Storage =====
    subgraph SG_STORE["3. Azure Managed Backends"]
        direction TB
        AMW[("<b>Azure Monitor Workspace</b><br/><code>defaultazuremonitorworkspace-cin</code><br/>Managed Prometheus TSDB")]:::storeM
        LAW[("<b>Log Analytics Workspace</b><br/>Logs &amp; Events Storage<br/><i>(Governed by DCR)</i>")]:::storeL
    end

    AM1 ==>|Metrics| AMW
    AMN ==>|Metrics| AMW
    AL1 ==>|Logs| LAW

    %% ===== 4. Visualization & Alerting =====
    subgraph SG_VIZ["4. Visualization &amp; Query"]
        direction TB
        GRAF["<b>Grafana Dashboards</b><br/>Azure Portal Grafana<br/><i>PromQL &amp; KQL</i>"]:::viz
        CI["<b>Container Insights</b><br/>AKS Monitor (Insights)"]:::viz
        ALERT["<b>Next Phase: Alerting</b><br/>Azure Monitor &amp; Prometheus<br/>Alert Rules → Notifications"]:::next
    end

    AMW -->|PromQL| GRAF
    AMW --> CI
    LAW -->|KQL| GRAF
    LAW --> CI
    AMW -.-> ALERT
    LAW -.-> ALERT
```

---

## 13.12 Upcoming Observability Work

The next implementation activities are:

1. Verify Data Collection Rules and Prometheus scrape configuration.
2. Inspect actual Prometheus scrape targets.
3. Validate metrics ingestion in Azure Monitor Workspace.
4. Verify log ingestion in Log Analytics Workspace.
5. Build custom AKS Cluster Overview dashboard.
6. Build Node Health dashboard.
7. Build Namespace and Pod monitoring dashboard.
8. Build MCQ application monitoring dashboard.
9. Configure Azure Monitor and Prometheus alerts.
10. Configure notification routing and operational alerts.

### Final architecture summary

| Monitoring Layer | Service |
|---|---|
| Metrics Sources | Kube-State-Metrics, Kubelet, cAdvisor, Node Exporter |
| Metrics Collection | Azure Monitor Agent – ama-metrics |
| Metrics Storage | Azure Monitor Workspace |
| Log Collection | Azure Monitor Agent – ama-logs |
| Log Storage | Log Analytics Workspace |
| Visualization | Grafana / Azure Monitor Insights |
| Query Language | PromQL for metrics, KQL for logs |
| Alerting | Azure Monitor Alerts and Prometheus alert rules |

The objective is to establish centralized AKS observability covering infrastructure health, Kubernetes workloads, containers, application performance and network behavior.



Continue from the running/stopped AKS lab state by verifying the cluster, Grafana deployment and Prometheus data source. Then build observability dashboards and alerts for the MCQ application and AKS cluster.
