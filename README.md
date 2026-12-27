![Azure MCQ Exam App Banner](<img width="1344" height="756" alt="image" src="https://github.com/user-attachments/assets/daab9e29-2997-40ca-9f70-ba6f2cdffc9b" />
)

# Azure MCQ Exam App – GitHub Actions, ACR, AKS and PostgreSQL

A hands-on cloud-native learning project that builds and deploys a Node.js MCQ application to Azure Kubernetes Service (AKS). The project demonstrates a source-to-container workflow with GitHub Actions, OpenID Connect (OIDC), Azure Container Registry (ACR), Kubernetes Deployments and Services, and a persistent PostgreSQL database running inside AKS.

The `enhance` branch adds server-side quiz scoring, persistent attempt history, a restricted PostgreSQL application user, an offline Study Helper, health probes, resource controls and container security settings.

> **Project status (27 December 2026):** The PostgreSQL StatefulSet was reported as `1/1` ready; the 5 GiB PVC and PV were `Bound`; all three `mcq-web` Pods were running; and the application was opened successfully through the AKS LoadBalancer. The individual application features and persistence behaviour should still be checked with the test checklist in this README.

---

## Contents

- [1. Project overview](#1-project-overview)
- [2. Application features](#2-application-features)
- [3. Architecture](#3-architecture)
- [4. Repository structure](#4-repository-structure)
- [5. Application and database design](#5-application-and-database-design)
- [6. Kubernetes resources](#6-kubernetes-resources)
- [7. Azure resources](#7-azure-resources)
- [8. GitHub Actions and ACR](#8-github-actions-and-acr)
- [9. Deploying the `enhance` branch](#9-deploying-the-enhance-branch)
- [10. Understanding the database connection](#10-understanding-the-database-connection)
- [11. Verification and testing](#11-verification-and-testing)
- [12. Troubleshooting](#12-troubleshooting)
- [13. Observability](#13-observability)
- [14. Security and production considerations](#14-security-and-production-considerations)
- [15. Cost management and shutdown](#15-cost-management-and-shutdown)
- [16. Useful commands](#16-useful-commands)
- [17. Learning outcomes](#17-learning-outcomes)

---

## 1. Project overview

### Goals

- Build a browser-based multiple-choice exam application for Azure, Docker and Kubernetes learning.
- Serve the front end and API from a Node.js 22 container.
- Calculate quiz scores on the server rather than trusting browser-submitted scores.
- Store anonymous quiz attempts in PostgreSQL and show attempt history in the application.
- Run the app with three Kubernetes replicas.
- Run PostgreSQL as a single-replica StatefulSet with persistent storage.
- Build and publish the container image from GitHub Actions without needing Docker Desktop on the developer laptop.
- Authenticate GitHub Actions to Azure using OIDC workload identity federation.
- Pull the image from ACR into AKS using the AKS kubelet managed identity.
- Practise Kubernetes configuration, Secrets, ConfigMaps, probes, scheduling, storage, Services and monitoring.

### Current project identifiers

| Item | Value |
|---|---|
| GitHub repository | `Shivam111199/Azure-project-AKS` |
| Feature branch | `enhance` |
| ACR | `acrmcqlab1` |
| ACR login server | `acrmcqlab1.azurecr.io` |
| ACR repository | `mcq-exam-app` |
| AKS cluster | `aks-mcq-lab` |
| AKS resource group | `RG-AKS-LEARN` |
| AKS location shown in Portal | India South Central |
| Kubernetes namespace | `mcq-lab` |
| App Deployment | `mcq-web` |
| App Service | `mcq-web-lb` |
| Database StatefulSet | `mcq-db` |
| Database Service | `mcq-db` (headless Service) |
| Database PVC | `mcq-db-data` |

Do not commit subscription IDs, tenant IDs, client IDs, passwords, external IP addresses or other environment-specific secrets to this README. Retrieve the current values from Azure Portal when needed.

---

## 2. Application features

The enhanced application has four main areas:

| Page | Purpose |
|---|---|
| Home | Landing page and navigation to the learning features |
| Practice | Multiple-choice practice across Azure, Docker and Kubernetes topics |
| My Attempts | Displays previous quiz attempts stored by the API in PostgreSQL |
| Study Helper | Offline, fixed-response learning helper for a limited set of cloud topics |

### Quiz workflow

1. The browser requests the quiz content from the application.
2. The learner selects answers and submits an attempt.
3. The Node.js API validates the request and calculates the score on the server.
4. The API writes the attempt to PostgreSQL.
5. The application displays the result and retrieves recent attempts for the learner.

The enhanced question set contains 15 questions, presented in groups of five. The server is the authority for the calculated score; browser-supplied values should not be treated as trusted scoring data.

### Attempt history

The application stores anonymous attempt information in PostgreSQL. The project documentation describes fields including:

- Attempt UUID and browser-generated anonymous learner UUID.
- Quiz ID, total questions, score and percentage.
- Duration and selected answers.
- Submission timestamp.

The anonymous learner identifier is kept in that browser's local storage. Clearing browser storage can result in a new learner identifier and therefore a separate attempt history. The application does not provide user accounts or authentication.

### Study Helper

The Study Helper is an offline, fixed-response feature. It does not call a third-party AI service. It is restricted to an allowlist of learning topics and includes request restrictions. Its client-side rate limit is a user-experience safeguard, not a server-side security boundary.

---

## 3. Architecture

### End-to-end architecture

![End-to-End Architecture](<img width="1344" height="756" alt="image" src="https://github.com/user-attachments/assets/0c3f3d0e-bf12-4458-9fa5-d55c00424c3c" />
)

```mermaid
flowchart TB
    DEV[Developer / VS Code] -->|Commit or push| GH[GitHub repository: enhance]
    GH -->|Push trigger| GHA[GitHub Actions workflow]
    GHA <-->|OIDC token exchange| ENTRA[Microsoft Entra ID App Registration]
    GHA -->|Build and push image| ACR[Azure Container Registry\nacrmcqlab1.azurecr.io]
    ACR -->|AcrPull via kubelet identity| AKS[AKS cluster: aks-mcq-lab]

    subgraph NS[Namespace: mcq-lab]
      SVC[mcq-web-lb\nLoadBalancer :80 → :3000]
      subgraph APP[Deployment: mcq-web · 3 replicas]
        P1[Node.js app Pod 1]
        P2[Node.js app Pod 2]
        P3[Node.js app Pod 3]
      end
      DBSVC[mcq-db\nHeadless Service :5432]
      DB[StatefulSet: mcq-db\nPostgreSQL 16 · 1 replica]
      PVC[PVC: mcq-db-data\n5 GiB · ReadWriteOnce]
      SECRET[Kubernetes Secret\nmcq-db-credentials]
      CM[ConfigMap\nmcq-db-init]
      P1 --> DBSVC
      P2 --> DBSVC
      P3 --> DBSVC
      DBSVC --> DB
      DB --- PVC
      SECRET -. credentials .-> DB
      SECRET -. app DB password .-> P1
      SECRET -. app DB password .-> P2
      SECRET -. app DB password .-> P3
      CM -. first-time DB initialization .-> DB
      APP --> SVC
    end
    AKS --> NS
    USER[Browser] -->|HTTP :80| SVC

    subgraph OBS[Azure monitoring integration]
      AMA[Azure Monitor agents\nama-metrics / ama-logs]
      AMW[Azure Monitor Workspace\nManaged Prometheus metrics]
      LAW[Log Analytics Workspace\ncontainer logs and events]
      GRAF[Azure Portal Grafana-based dashboards\nand Container Insights]
      AMA --> AMW
      AMA --> LAW
      AMW --> GRAF
      LAW --> GRAF
    end
    AKS -. telemetry .-> AMA
```

### Request flow

1. A user opens the public IP assigned to `mcq-web-lb` on port 80.
2. The Service selects Pods labelled `app: mcq-web` and forwards traffic to container port 3000.
3. The Node.js API handles the request.
4. For database operations, the app resolves `mcq-db` inside the `mcq-lab` namespace and connects over TCP port 5432.
5. PostgreSQL stores attempt data on the persistent volume mounted through `mcq-db-data`.

### Build and deployment separation

The current workflow is **CI plus manual deployment**:

- **CI:** GitHub Actions checks out the source, builds the image and pushes tags to ACR.
- **Deployment (CD):** The Kubernetes manifests are applied or the existing Deployment is edited through Azure Portal / Cloud Shell.

A successful image build does not, by itself, update the running AKS Pods. The Deployment must be updated to use the new immutable image tag.

---

## 4. Repository structure

The project documentation identifies the following source and deployment files. Verify the live `enhance` branch tree before changing paths or adding further files.

```text
Azure-project-AKS/
├── index.html
├── styles.css
├── app.js
├── server.js
├── server.test.js
├── package.json
├── package-lock.json
├── Dockerfile
├── .dockerignore
├── docs/
│   └── images/
│       ├── banner.png
│       ├── architecture.png
│       ├── database-connection.png
│       ├── k8s-security-probes.png
│       ├── cicd-oidc.png
│       ├── troubleshooting.png
│       ├── observability.png
│       └── useful-commands.png
├── k8s/
│   ├── namespace.yaml
│   ├── deployment.yaml
│   ├── service.yaml
│   └── database.yaml
└── .github/
    └── workflows/
        └── build-push-acr.yml
```

| File | Responsibility |
|---|---|
| `index.html` | Browser page structure and application sections |
| `styles.css` | User interface styling |
| `app.js` | Browser-side navigation, answer selection, quiz interaction and Study Helper behaviour |
| `server.js` | Node.js API, server-side validation/scoring, static hosting and PostgreSQL access |
| `server.test.js` | Automated tests for scoring and request validation |
| `package.json` | Node.js package metadata, dependencies and scripts |
| `package-lock.json` | Reproducible dependency versions for `npm ci` |
| `Dockerfile` | Creates the Node.js container image |
| `.dockerignore` | Excludes unnecessary files from the Docker build context |
| `docs/images/` | Visual architecture, pipeline, troubleshooting and cheat-sheet diagrams |
| `k8s/namespace.yaml` | Creates the `mcq-lab` namespace |
| `k8s/deployment.yaml` | Runs the three Node.js application replicas |
| `k8s/service.yaml` | Exposes the app through the LoadBalancer Service |
| `k8s/database.yaml` | Creates the PostgreSQL Service, PVC, initialization ConfigMap and StatefulSet |
| `.github/workflows/build-push-acr.yml` | Builds and pushes the application image to ACR |

---

## 5. Application and database design

### Application runtime

- Runtime: Node.js 22 (Alpine-based container image as documented for this project).
- Container port: `3000`.
- `PORT` environment variable: `3000`.
- The Docker image is built on a GitHub-hosted runner; local Docker Desktop is not required for the CI build.
- The container runs as a non-root user and the Kubernetes Deployment applies a restrictive security context.

### Database runtime

- Engine: PostgreSQL 16 (`postgres:16-alpine`).
- Deployment controller: StatefulSet `mcq-db`.
- Replicas: 1.
- Database name: `mcq_lab`.
- Bootstrap/admin user: `postgres` (provided through the Kubernetes Secret).
- Application database user: `mcq_app` (created by the initialization script).
- Database port: `5432`.
- Persistent data path: `/var/lib/postgresql/data`, with `PGDATA` set to `/var/lib/postgresql/data/pgdata`.

### How PostgreSQL is initialized

`k8s/database.yaml` creates a ConfigMap named `mcq-db-init` containing `init-db.sh`. The ConfigMap is mounted into the official PostgreSQL image's `/docker-entrypoint-initdb.d` directory.

On the **first initialization of an empty PostgreSQL data directory**, the image runs the script. It creates the restricted login role `mcq_app` using `MCQ_APP_PASSWORD`, grants it permission to connect to the configured database and grants create permission on the `public` schema. The application then connects with this restricted user rather than the PostgreSQL administrator.

**Important:** PostgreSQL entrypoint initialization scripts run only when the data directory is empty. They do not automatically rerun on every Pod restart or when a ConfigMap changes. If a PVC already contains an initialized database, changing the initialization script or Secret does not recreate the role/password inside that database. Use a deliberate SQL migration or password-rotation procedure for an existing database. Do not delete the PVC to force initialization unless the data is intentionally disposable.

---

## 6. Kubernetes resources

All application and database resources are placed in namespace `mcq-lab`.

![Kubernetes Security and Health Probes](<img width="1344" height="756" alt="image" src="https://github.com/user-attachments/assets/1144d0d2-61e7-483a-9f59-79ff9522b002" />
)

### 6.1 Application Deployment: `mcq-web`

| Setting | Value |
|---|---|
| Kind | Deployment |
| Replicas | 3 |
| Container | `mcq-web` |
| Container port | 3000/TCP |
| Image repository | `acrmcqlab1.azurecr.io/mcq-exam-app` |
| Image tag | Immutable commit-SHA tag (see deployment record below) |
| CPU request | 100m |
| Memory request | 128 MiB |
| CPU limit | 500m |
| Memory limit | 256 MiB |

The application Pod uses the following security settings:

- `allowPrivilegeEscalation: false`.
- `readOnlyRootFilesystem: true`.
- `runAsNonRoot: true` and `runAsUser: 1000`.
- Drop all Linux capabilities.
- `seccompProfile: RuntimeDefault`.

If a future application change needs to write to `/tmp` or another path, explicitly mount a writable `emptyDir` at that path rather than disabling the read-only root filesystem without review.

### 6.2 Health probes

| Probe | Endpoint | Purpose |
|---|---|---|
| Startup | `/api/health/ready` | Gives the app time to start and establish database readiness |
| Readiness | `/api/health/ready` | Allows traffic only when the app and database-backed readiness check are healthy |
| Liveness | `/api/health/live` | Checks whether the Node.js process is alive without requiring database readiness |

A failed readiness probe removes a Pod from Service endpoints; a failed liveness probe can cause Kubernetes to restart the container. The startup probe delays the other probes while the application is starting.

### 6.3 Application Service: `mcq-web-lb`

| Setting | Value |
|---|---|
| Type | `LoadBalancer` |
| Protocol | TCP |
| Service port | 80 |
| Target port | 3000 (named container port `http`) |
| Selector | `app: mcq-web` |

The Service provisions an Azure load-balancing endpoint and external IP. Open `http://<EXTERNAL-IP>` to access the lab app. HTTPS/TLS and a managed ingress are not configured in this learning deployment.

### 6.4 PostgreSQL Service: `mcq-db`

The database Service is headless (`clusterIP: None`) and listens on TCP port `5432`. It selects Pods labelled `app: mcq-db`. The app uses `PGHOST=mcq-db`; Kubernetes DNS resolves this Service name within the same namespace.

The database is not exposed through the public LoadBalancer. Application Pods connect to it through the cluster network.

### 6.5 PostgreSQL PersistentVolumeClaim: `mcq-db-data`

| Setting | Value |
|---|---|
| Requested capacity | 5 GiB |
| Access mode | `ReadWriteOnce` |
| StorageClass | `default` |
| Provisioner | `disk.csi.azure.com` |
| Binding mode shown in Portal | `WaitForFirstConsumer` |
| Observed status after deployment | PVC `Bound`; PV `Bound` |

The AKS Storage page showed the `default` StorageClass marked as Default, with the Azure Disk CSI provisioner. The claim binds to a dynamically provisioned Azure managed disk when the Pod is scheduled.

The StorageClass reclaim policy shown in Portal was `Delete`. Deleting the PVC may therefore lead to deletion of the associated dynamically provisioned disk. Treat the PVC as the database's persistent data boundary; do not delete it during routine application updates.

### 6.6 PostgreSQL StatefulSet: `mcq-db`

| Setting | Value |
|---|---|
| Image | `postgres:16-alpine` |
| Replicas | 1 |
| CPU request / limit | 100m / 500m |
| Memory request / limit | 256 MiB / 512 MiB |
| Data PVC | `mcq-db-data` |
| Initialization ConfigMap | `mcq-db-init` |
| Credentials Secret | `mcq-db-credentials` |

The StatefulSet's single replica and single persistent disk are appropriate for a learning lab, not a highly available production database architecture.

---

## 7. Azure resources

The following values reflect the Azure Portal and Kubernetes configuration observed during the lab. Resource state, node count, IP addresses and service versions can change; verify them in Portal before using operational commands.

| Azure resource | Observed configuration |
|---|---|
| AKS cluster | `aks-mcq-lab` |
| AKS resource group | `RG-AKS-LEARN` |
| AKS location | India South Central |
| AKS Kubernetes version | `1.36.6` shown in Portal at the time of capture |
| AKS pricing tier | Free |
| AKS network mode | Azure CNI Overlay |
| AKS node pool | `agentpool` |
| ACR | `acrmcqlab1` |
| ACR resource group | `rg-webapp-lab` |
| ACR region / SKU | Central India / Basic |
| ACR admin user | Disabled |
| AKS–ACR integration | Configured; `az aks check-acr` was previously successful |
| Storage | Azure Disk CSI through the `default` StorageClass |

The AKS Free management tier does not make worker-node compute, managed disks, public IPs, LoadBalancer resources, ACR or monitoring ingestion free.

---

## 8. GitHub Actions and ACR

![CI/CD Pipeline and OIDC Identity](<img width="1344" height="756" alt="image" src="https://github.com/user-attachments/assets/c3e1dc96-2825-4604-8953-a30534b02cc3" />
)

### 8.1 Build workflow

Workflow file:

```text
.github/workflows/build-push-acr.yml
```

The workflow uses a GitHub-hosted runner to:

1. Check out the repository and branch that triggered the run.
2. Authenticate to Azure using OIDC workload identity federation and GitHub repository secrets.
3. Obtain a temporary ACR access token.
4. Log in to `acrmcqlab1.azurecr.io`.
5. Set up Docker Buildx.
6. Build the image from the repository Dockerfile.
7. Push the `latest` tag and a full Git commit-SHA tag to ACR.

Expected image format:

```text
acrmcqlab1.azurecr.io/mcq-exam-app:latest
acrmcqlab1.azurecr.io/mcq-exam-app:<full-git-commit-sha>
```

Prefer the immutable commit-SHA tag for deployment. `latest` is a moving tag and can be overwritten by a later build from another branch.

### 8.2 OIDC identity and permissions

The Entra ID App Registration is named `github-acr-mcq-lab`. Its federated credentials must match the GitHub repository and the branch context allowed to run the workflow. Keep a separate branch-scoped federated credential for each branch that needs to authenticate, for example `main` and `enhance`.

The GitHub service principal receives permission to push images to ACR:

- `AcrPush` when the registry uses the registry-level RBAC permission mode.
- If the registry uses RBAC + ABAC Repository Permissions, use the appropriate repository writer role and repository condition instead.

The AKS kubelet managed identity has the image-pull permission needed to pull from ACR. This is separate from the GitHub identity: GitHub pushes, AKS pulls.

### 8.3 GitHub repository secrets

The workflow references these GitHub Actions repository secrets:

| Secret | Purpose |
|---|---|
| `AZURE_CLIENT_ID` | App Registration application/client ID |
| `AZURE_TENANT_ID` | Microsoft Entra tenant/directory ID |
| `AZURE_SUBSCRIPTION_ID` | Azure subscription ID |

Do not store Azure client secrets or database passwords in the repository. The OIDC workflow avoids a long-lived Azure client secret.

### 8.4 Branch trigger

The `enhance` branch must be included in the workflow's `push.branches` filter if the workflow is intended to run on pushes to that branch. A branch-scoped federated credential must also exist for the `enhance` branch. Verify the actual workflow file and Entra federated credential list before relying on future builds.

---

## 9. Deploying the `enhance` branch

The project was deployed using Azure Portal for Kubernetes YAML operations. The same resources can also be managed through Azure Cloud Shell with `kubectl`.

### 9.1 Build the branch image

1. Push the updated code to `enhance`.
2. Open GitHub → Actions.
3. Confirm the build-and-push workflow ran for branch `enhance` and completed successfully.
4. Open Azure Portal → Container registries → `acrmcqlab1` → Repositories → `mcq-exam-app` → Tags.
5. Copy the full commit-SHA tag produced by that run.

Do not assume a tag belongs to `enhance` from its name alone. Confirm the GitHub Actions run's branch and commit SHA.

### 9.2 Connect to AKS from Cloud Shell

Open Azure Portal → Cloud Shell → Bash. The following commands find the resource group by cluster name and obtain credentials:

```bash
AKS_RG=$(az aks list \
  --query "[?name=='aks-mcq-lab'].resourceGroup | [0]" \
  -o tsv)

az aks get-credentials \
  --resource-group "$AKS_RG" \
  --name aks-mcq-lab \
  --overwrite-existing

kubectl get nodes -o wide
kubectl get namespaces
```

The Azure Portal also provides a Kubernetes resource UI for viewing workloads, storage and configuration.

### 9.3 Create the namespace

```bash
kubectl apply -f k8s/namespace.yaml
kubectl get namespace mcq-lab
```

### 9.4 Create the database Secret

The namespace must exist before creating the namespaced Secret. The Secret is named `mcq-db-credentials` and contains four keys:

| Key | Meaning |
|---|---|
| `POSTGRES_DB` | Database name (`mcq_lab`) |
| `POSTGRES_USER` | PostgreSQL bootstrap/admin username (`postgres`) |
| `POSTGRES_PASSWORD` | PostgreSQL bootstrap/admin password |
| `MCQ_APP_PASSWORD` | Password used by the restricted `mcq_app` role |

The Secret was created through the AKS Portal's **Apply a YAML** experience. A Cloud Shell alternative is:

```bash
read -s -p "PostgreSQL admin password: " DB_ADMIN_PASSWORD; echo
read -s -p "Application database password: " APP_DB_PASSWORD; echo

kubectl create secret generic mcq-db-credentials \
  --namespace mcq-lab \
  --from-literal=POSTGRES_DB=mcq_lab \
  --from-literal=POSTGRES_USER=postgres \
  --from-literal=POSTGRES_PASSWORD="$DB_ADMIN_PASSWORD" \
  --from-literal=MCQ_APP_PASSWORD="$APP_DB_PASSWORD"

unset DB_ADMIN_PASSWORD APP_DB_PASSWORD
```

If the Secret already exists, do not blindly create it again. Check its name and key names without printing values:

```bash
kubectl get secret mcq-db-credentials -n mcq-lab
kubectl get secret mcq-db-credentials -n mcq-lab \
  -o go-template='{{range $k, $v := .data}}{{printf "%s\n" $k}}{{end}}'
```

Never print, commit or share decoded Secret values.

### 9.5 Apply the database resources

The `k8s/database.yaml` manifest contains four resources separated by YAML document separators (`---`):

1. Headless Service `mcq-db` on port 5432.
2. PVC `mcq-db-data`, 5 GiB, `ReadWriteOnce`, StorageClass `default`.
3. ConfigMap `mcq-db-init` with the PostgreSQL initialization script.
4. StatefulSet `mcq-db`, one replica, using PostgreSQL 16.

Apply and inspect:

```bash
kubectl apply -f k8s/database.yaml

kubectl get pvc,pv -n mcq-lab
kubectl get statefulset mcq-db -n mcq-lab
kubectl get pods -n mcq-lab -o wide
kubectl rollout status statefulset/mcq-db -n mcq-lab
```

Expected result after the first deployment:

- PVC `mcq-db-data`: `Bound`.
- Associated PV: `Bound`.
- StatefulSet `mcq-db`: desired 1, ready 1.
- Database Pod: `mcq-db-0`, Running and Ready.

**Data protection:** The PVC is persistent storage. Do not delete it during an application redeployment. With the observed StorageClass reclaim policy set to `Delete`, deleting the claim can remove its dynamically provisioned disk.

### 9.6 Deploy or update the application

Update the image field in `k8s/deployment.yaml` with the full SHA tag produced by the `enhance` build:

```yaml
image: acrmcqlab1.azurecr.io/mcq-exam-app:<FULL_COMMIT_SHA>
```

Apply the manifest:

```bash
kubectl apply -f k8s/deployment.yaml
kubectl rollout status deployment/mcq-web -n mcq-lab
kubectl get deployment mcq-web -n mcq-lab
kubectl get pods -n mcq-lab -o wide
```

When using the Azure Portal UI, update the existing `mcq-web` Deployment using **Edit YAML**. Do not try to create a second Deployment with the same name. The Portal deployment process used for this lab was:

1. AKS → Kubernetes resources → Workloads → Deployments.
2. Select the existing `mcq-web` Deployment in namespace `mcq-lab`.
3. Choose Edit YAML.
4. Update the image to the new full SHA tag and ensure the configuration matches the branch manifest.
5. Save/update and wait for the rollout.

### 9.7 Apply or verify the public Service

```bash
kubectl apply -f k8s/service.yaml
kubectl get service mcq-web-lb -n mcq-lab --watch
```

Open the external IP when allocated:

```text
http://<EXTERNAL-IP>
```

The application was successfully opened through the external IP after the three application Pods were running.

### 9.8 Deployment image observed during this deployment

The Deployment YAML shared during the rollout used this immutable tag:

```text
acrmcqlab1.azurecr.io/mcq-exam-app:e2eaf78c37cdd036d10bced9c48a2f8f11bb2467
```

The ACR screenshot showed that this tag existed and shared a digest with `latest` at the time of inspection. To maintain reliable traceability, confirm the corresponding GitHub Actions run and source commit before treating this tag as the definitive release record.

---

## 10. Understanding the database connection

This section explains how the Node.js application reaches PostgreSQL inside AKS.

### Connection settings in the application Pod

The Deployment sets these environment variables:

| Variable | Value / source | Purpose |
|---|---|---|
| `PORT` | `3000` | Node.js HTTP listening port |
| `PGHOST` | `mcq-db` | Kubernetes Service DNS name for PostgreSQL |
| `PGPORT` | `5432` | PostgreSQL TCP port |
| `PGDATABASE` | Secret key `POSTGRES_DB` | Database name (`mcq_lab`) |
| `PGUSER` | `mcq_app` | Restricted application database user |
| `PGPASSWORD` | Secret key `MCQ_APP_PASSWORD` | Password for `mcq_app` |

The app deliberately does **not** use the PostgreSQL administrator password. `POSTGRES_PASSWORD` is used by the PostgreSQL image for initial database bootstrap; `MCQ_APP_PASSWORD` is used to create and authenticate the restricted application account.

### Connection path

![Database Connection and Persistence](<img width="1344" height="756" alt="image" src="https://github.com/user-attachments/assets/b778810c-d5fc-45de-ba16-91858c88aa72" />
)

```mermaid
flowchart LR
    APP[mcq-web Pod] -->|PGHOST=mcq-db\nPGPORT=5432| DNS[Kubernetes Service DNS]
    DNS --> SVC[Headless Service: mcq-db]
    SVC --> DB[StatefulSet Pod: mcq-db-0]
    DB --> PG[(Database: mcq_lab)]
    DB --- PVC[PVC: mcq-db-data · 5Gi]
    SECRET[Kubernetes Secret] -. PGDATABASE / PGPASSWORD .-> APP
    SECRET -. bootstrap credentials .-> DB
    CM[ConfigMap: mcq-db-init] -. first initialization only .-> DB
```

### Why use a Kubernetes Service name?

Pod IP addresses can change when Pods are rescheduled. The application connects to the stable Service name `mcq-db`, not to a hard-coded Pod IP or public IP. Because the application and database are in the same namespace, `mcq-db` is sufficient as the host value. The fully qualified service DNS name is:

```text
mcq-db.mcq-lab.svc.cluster.local
```

### Why use a separate database role?

Using `mcq_app` follows the principle of least privilege. The application does not need the PostgreSQL superuser credentials to write quiz attempts. The initialization SQL grants `CONNECT` on the database and `CREATE` on the `public` schema to `mcq_app`. Review and narrow schema/table privileges further if the application grows beyond this lab.

### How data persists

The PostgreSQL container mounts the PVC `mcq-db-data` at `/var/lib/postgresql/data`. The actual `PGDATA` directory is `/var/lib/postgresql/data/pgdata`. Pod replacement does not intentionally erase the data because the database files are on the persistent volume, not only in the container's writable layer.

A persistent volume is not a backup. Configure and test backups before storing important data.

---

## 11. Verification and testing

### Infrastructure verification

Run the following from Cloud Shell:

```bash
# Nodes and namespace
kubectl get nodes -o wide
kubectl get namespace mcq-lab

# Application
kubectl get deployment mcq-web -n mcq-lab
kubectl get replicasets -n mcq-lab
kubectl get pods -n mcq-lab -o wide
kubectl rollout status deployment/mcq-web -n mcq-lab

# Database
kubectl get statefulset mcq-db -n mcq-lab
kubectl get pod mcq-db-0 -n mcq-lab
kubectl rollout status statefulset/mcq-db -n mcq-lab

# Storage
kubectl get pvc -n mcq-lab
kubectl get pv
kubectl describe pvc mcq-db-data -n mcq-lab

# Services and events
kubectl get services -n mcq-lab
kubectl get endpoints -n mcq-lab
kubectl get events -n mcq-lab --sort-by=.lastTimestamp
```

### Confirm the image actually running

```bash
kubectl get deployment mcq-web -n mcq-lab \
  -o jsonpath='{.spec.template.spec.containers[?(@.name=="mcq-web")].image}{"\n"}'
```

### Confirm application environment-variable names without printing secrets

```bash
kubectl get deployment mcq-web -n mcq-lab -o yaml
```

Review the `env` section carefully. Avoid copying secret values from output into tickets or screenshots.

### Inspect logs

```bash
kubectl logs deployment/mcq-web -n mcq-lab --tail=100
kubectl logs mcq-db-0 -n mcq-lab --tail=100
```

### Functional test checklist

- [ ] Home page loads from the LoadBalancer external IP.
- [ ] Practice page displays the expected question set.
- [ ] Quiz submission returns a server-calculated score.
- [ ] My Attempts displays the saved attempt.
- [ ] Refreshing the page retains the attempt history for the same browser learner ID.
- [ ] Study Helper responds for supported topics and handles restricted requests as designed.
- [ ] An app Pod restart does not remove previously stored attempt history.
- [ ] The app readiness endpoint succeeds when PostgreSQL is available.

The website's successful opening and the Kubernetes replica/storage states were confirmed during the deployment. Mark each functional check complete only after performing it.

---

## 12. Troubleshooting

![Troubleshooting Quick-Fix Guide]

### `mcq-web already exists`

The Deployment already exists. Use **Workloads → Deployments → mcq-web → Edit YAML** to update it, or use `kubectl apply -f k8s/deployment.yaml`. Do not attempt to create a second Deployment with the same name.

### Pod stuck in `Pending` / `Insufficient cpu`

Kubernetes schedules based on resource requests and node allocatable capacity, not only instantaneous CPU usage.

```bash
kubectl get pods -n mcq-lab -o wide
kubectl describe pod <POD_NAME> -n mcq-lab
kubectl describe node <NODE_NAME>
kubectl get events -n mcq-lab --sort-by=.lastTimestamp
```

An earlier stage of this lab had application Pods stuck in Pending because the original single `Standard_DS2_v2` node had nearly all allocatable CPU reserved by existing system and monitoring Pods. Scaling the node pool to two nodes resolved that scheduling issue at the time. Recheck actual capacity before changing node count again.

### PVC remains `Pending`

The `default` StorageClass uses `WaitForFirstConsumer`, so the PVC may remain Pending until a Pod that uses it is scheduled. Inspect the PVC events and PostgreSQL Pod scheduling state:

```bash
kubectl describe pvc mcq-db-data -n mcq-lab
kubectl describe pod mcq-db-0 -n mcq-lab
kubectl get storageclass
```

Do not create a duplicate PVC or manually create a PV unless the provisioning events show a specific reason.

### PostgreSQL Pod not Ready

```bash
kubectl describe pod mcq-db-0 -n mcq-lab
kubectl logs mcq-db-0 -n mcq-lab --tail=200
kubectl get secret mcq-db-credentials -n mcq-lab
kubectl get pvc mcq-db-data -n mcq-lab
```

Check that all four Secret keys exist. Never print or share decoded values. If a database volume has already been initialized, remember that the init script does not rerun on restart.

### Application readiness probe failing

The readiness endpoint checks database-backed readiness. Investigate the database connection before weakening the probe:

```bash
kubectl logs deployment/mcq-web -n mcq-lab --tail=200
kubectl get endpoints mcq-db -n mcq-lab
kubectl get pod mcq-db-0 -n mcq-lab
kubectl describe pod <APP_POD_NAME> -n mcq-lab
```

Check `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` and the Secret key reference for `PGPASSWORD`. The expected application database user is `mcq_app`, not `postgres`.

### `ImagePullBackOff` or `ErrImagePull`

- Confirm the repository and exact tag exist in ACR.
- Check that the image reference is spelled correctly.
- Verify AKS has ACR pull permission through its kubelet managed identity.
- Check Pod events for authorization or image-not-found errors.

```bash
az aks check-acr \
  --resource-group "$AKS_RG" \
  --name aks-mcq-lab \
  --acr acrmcqlab1.azurecr.io

kubectl describe pod <APP_POD_NAME> -n mcq-lab
```

### Roll back the application Deployment

```bash
kubectl rollout history deployment/mcq-web -n mcq-lab
kubectl rollout undo deployment/mcq-web -n mcq-lab
kubectl rollout status deployment/mcq-web -n mcq-lab
```

A rollback changes the application Deployment revision. It does not roll back database schema changes. Database migrations must be planned separately.

---

## 13. Observability

![Observability and Monitoring Stack](<img width="1344" height="756" alt="image" src="https://github.com/user-attachments/assets/2a089e13-098b-48d3-9e5f-81585ddea5b3" />
)

The AKS cluster was integrated with Azure Monitor. The observed components in `kube-system` included:

- `ama-metrics` – managed Prometheus metrics collection agents.
- `ama-metrics-node` – node-level metrics collection DaemonSet.
- `ama-metrics-ksm` – kube-state-metrics collection components.
- `ama-metrics-operator-targets` – supported scrape target configuration components.
- `ama-logs` and `ama-logs-rs` – log collection components.

Metrics are sent to an Azure Monitor Workspace. The observed Prometheus data source was named `defaultazuremonitorworkspace-cin`. Container logs and related data are sent to the associated Log Analytics Workspace according to the configured collection rules.

The Portal exposed Grafana-based dashboards and Container Insights. No separate self-managed Grafana Pod inside the AKS cluster was identified during the earlier inspection. Do not describe the visualization as a self-hosted Grafana workload unless a separate Grafana deployment is later installed and verified.

### Suggested monitoring views

- Cluster and node health / readiness.
- Namespace and Pod status.
- Deployment desired versus available replicas.
- Container CPU and memory requests/usage.
- Pod restarts and readiness failures.
- Node and Pod network traffic.
- Application request/availability metrics where instrumented.
- PostgreSQL Pod health, restarts and PVC capacity.

### Useful monitoring commands

```bash
kubectl get pods -n kube-system | grep -E 'ama-metrics|ama-logs'
kubectl get daemonsets,deployments -n kube-system | grep -E 'ama-metrics|ama-logs'
kubectl get pods -n mcq-lab -o wide
```

The presence of collection agents alone does not prove that every metric or application-specific metric is being scraped. Validate the Azure Monitor Workspace data source, scrape configuration and query results before treating a metric as available.

---

## 14. Security and production considerations

This is a learning project, not a production-ready examination platform.

- The application has no user authentication or account management. It uses an anonymous browser learner ID; do not store personal, confidential or sensitive information.
- The Study Helper is not a general-purpose AI service. It uses fixed local responses.
- The PostgreSQL StatefulSet has one replica and no demonstrated high-availability or automated disaster-recovery design.
- The PVC provides persistence, not backup. Configure and test database backups and restores.
- The LoadBalancer is exposed over HTTP in this lab. Production use requires TLS, a suitable ingress/API gateway, network restrictions and a reviewed threat model.
- Kubernetes Secrets are base64-encoded Kubernetes API objects, not a substitute for a dedicated secret-management and encryption-at-rest strategy. Protect RBAC access and consider Azure Key Vault integration for production.
- OIDC federation is preferred over long-lived Azure service-principal secrets. Keep branch-scoped federated credentials narrowly scoped.
- Keep ACR admin user disabled and grant GitHub push / AKS pull permissions only where required.
- Validate image provenance, dependency updates and container vulnerability scans before production use.
- Apply database schema changes through migrations and review compatibility with currently running app replicas.

---

## 15. Cost management and shutdown

The AKS Free management tier does not remove charges for underlying resources. Review Azure Cost Management for:

- AKS worker-node virtual machines and attached disks.
- PostgreSQL persistent managed disk (continues to incur storage cost while retained).
- ACR Basic registry.
- LoadBalancer and Public IP resources.
- Azure Monitor / Log Analytics ingestion and retention.
- Any additional network resources.

AKS can be stopped and started using Azure CLI. Use the AKS resource group, not the node resource group's managed resource group:

```bash
AKS_RG=$(az aks list \
  --query "[?name=='aks-mcq-lab'].resourceGroup | [0]" \
  -o tsv)

# Stop the AKS cluster
az aks stop --name aks-mcq-lab --resource-group "$AKS_RG"

# Start the AKS cluster later
az aks start --name aks-mcq-lab --resource-group "$AKS_RG"
```

After starting, check:

```bash
az aks get-credentials \
  --resource-group "$AKS_RG" \
  --name aks-mcq-lab \
  --overwrite-existing

kubectl get nodes
kubectl get pods -A
```

Stopping AKS does not delete ACR or automatically remove every billable Azure resource. Managed disks, ACR, Public IPs and monitoring resources may continue to incur charges. Do not delete the namespace or PVC if you intend to retain the PostgreSQL data.

---

## 16. Useful commands

![Useful Commands Cheat Sheet](<img width="1344" height="756" alt="image" src="https://github.com/user-attachments/assets/4853d21f-ab14-4eed-905f-894e960cacfe" />
)

### AKS connection

```bash
AKS_RG=$(az aks list --query "[?name=='aks-mcq-lab'].resourceGroup | [0]" -o tsv)
az aks get-credentials --resource-group "$AKS_RG" --name aks-mcq-lab --overwrite-existing
kubectl config current-context
kubectl get nodes -o wide
```

### Namespace and workloads

```bash
kubectl get namespaces
kubectl get all -n mcq-lab
kubectl get deployments,statefulsets,replicasets -n mcq-lab
kubectl get pods -n mcq-lab -o wide
kubectl get services,endpoints -n mcq-lab
```

### Persistent storage

```bash
kubectl get storageclass
kubectl get pvc -n mcq-lab
kubectl get pv
kubectl describe pvc mcq-db-data -n mcq-lab
```

### Logs and events

```bash
kubectl logs deployment/mcq-web -n mcq-lab --tail=100
kubectl logs mcq-db-0 -n mcq-lab --tail=100
kubectl get events -n mcq-lab --sort-by=.lastTimestamp
```

### Deployment image and rollout

```bash
kubectl get deployment mcq-web -n mcq-lab -o wide
kubectl rollout status deployment/mcq-web -n mcq-lab
kubectl rollout history deployment/mcq-web -n mcq-lab
```

### ACR repository and tags

```bash
az acr repository list --name acrmcqlab1 --output table
az acr repository show-tags \
  --name acrmcqlab1 \
  --repository mcq-exam-app \
  --orderby time_desc \
  --output table
```

---

## 17. Learning outcomes

This project provides practical experience with:

1. **Application containerization:** Dockerfile, build context, image tags and immutable releases.
2. **CI:** GitHub Actions, hosted runners, Docker Buildx and automated image publishing.
3. **Cloud identity:** Microsoft Entra ID, OIDC federation and least-privilege ACR push access.
4. **Container registry:** ACR repositories, tags, image push and AKS image pull.
5. **Kubernetes workloads:** Namespace, Deployment, ReplicaSet, Pod and StatefulSet.
6. **Kubernetes networking:** Cluster Service DNS, headless Service and LoadBalancer Service.
7. **Configuration and secrets:** ConfigMap, Kubernetes Secret and environment-variable references.
8. **Persistent storage:** StorageClass, PVC, PV, Azure Disk CSI and `ReadWriteOnce`.
9. **Application reliability:** Startup, readiness and liveness probes; rollout and rollback.
10. **Container security:** Non-root execution, read-only root filesystem, dropped capabilities and seccomp.
11. **Troubleshooting:** CPU scheduling, image pulls, database readiness, persistent storage and application logs.
12. **Observability:** Azure Monitor, Managed Prometheus, Log Analytics, Container Insights and Grafana-based dashboards.

The project is complete as a working learning deployment. Further production-oriented exercises could include automated CD, Helm, HPA, ingress with TLS, managed database migration, Key Vault integration, alerting, backups, restore testing and disaster recovery.

---

## Project completion snapshot

| Area | Outcome |
|---|---|
| Enhanced application | Implemented on `enhance` branch |
| GitHub Actions image build | Image published to ACR |
| ACR repository | `mcq-exam-app` available |
| AKS cluster | `aks-mcq-lab` running |
| Database Secret | `mcq-db-credentials` created |
| PostgreSQL | StatefulSet reported 1 desired / 1 updated / 1 ready |
| Persistent storage | 5 GiB PVC and PV reported Bound |
| Application | 3 Pods reported Running after Deployment update |
| Public access | Application opened through LoadBalancer external IP |
| Observability | Azure Monitor / Managed Prometheus integration present |

