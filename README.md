# Azure MCQ Exam App – GitHub Actions, ACR and AKS Lab

A hands-on cloud-native project used to learn the end-to-end container and Kubernetes workflow without requiring Docker Desktop on the developer laptop.

The application is a small static MCQ exam website built with HTML, CSS and JavaScript, served by Nginx inside a Docker container. GitHub Actions builds the Docker image in a hosted runner and pushes it to Azure Container Registry (ACR). Azure Kubernetes Service (AKS) pulls the image and runs the application in Kubernetes Pods.

<img width="1344" height="756" alt="image" src="https://github.com/user-attachments/assets/c34ad435-780b-46e2-88cf-5fe87d8b7c81" />

---

## 1. Project objectives

- Build a simple MCQ exam website.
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
        VSC["VS Code<br/>HTML / CSS / JS + Dockerfile<br/><i>(No local Docker Desktop)</i>"]:::dev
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
            DEP["Deployment: <b>mcq-web</b><br/>Replicas: 2 | Probes: HTTP /<br/>Req: 50m / 64Mi | Lim: 250m / 128Mi"]:::aks

            subgraph SG_NODES["Node Pool: agentpool (2 × Standard_DS2_v2, Ubuntu)"]
                direction LR
                P1["<b>MCQ Pod 1</b><br/>Nginx Alpine :80"]:::pod
                P2["<b>MCQ Pod 2</b><br/>Nginx Alpine :80"]:::pod
            end

            SVC["Service: <b>mcq-web-lb</b><br/>Type: LoadBalancer | TCP :80"]:::net

            DEP --> P1
            DEP --> P2
            P1 --> SVC
            P2 --> SVC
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
| Kubernetes Deployment | `mcq-web` | Desired replica count: 2 |
| Kubernetes Service | `mcq-web-lb` | Type: `LoadBalancer`, TCP port 80 |
| Application container port | `80` | Nginx HTTP port |

**Resource group note:** The ACR was created in `rg-webapp-lab`. The AKS cluster's resource group should be taken from the AKS Overview page in the Azure Portal. AKS also creates a separate managed resource group for its infrastructure; do not confuse the two.

---

## 3. Application files

The repository contains the following project files:

```text
Azure-project-AKS/
│
├── index.html                 # MCQ application page
├── styles.css                 # Application styling
├── app.js                     # Questions, answer selection and scoring
├── Dockerfile                 # Nginx container image instructions
├── .dockerignore              # Files excluded from Docker build context
│
├── k8s/
│   ├── namespace.yaml          # Creates namespace mcq-lab
│   ├── deployment.yaml         # Deploys two application replicas
│   └── service.yaml            # Exposes the Pods through LoadBalancer
│
└── .github/
    └── workflows/
        └── build-push-acr.yml  # Builds and pushes image to ACR
```

### Run the application locally

Docker is not required to preview the static website.

1. Extract/open the repository folder in VS Code.
2. Open `index.html` in a browser, or use the VS Code Live Server extension.
3. Confirm that the MCQ page loads and that answer selection, submission, score and retake behavior work.

### Dockerfile purpose

The Dockerfile uses the Nginx stable Alpine image, removes the default Nginx web content, copies the static application files into `/usr/share/nginx/html/`, exposes port 80 and keeps Nginx in the foreground.

```dockerfile
FROM nginx:stable-alpine

RUN rm -rf /usr/share/nginx/html/*
COPY index.html styles.css app.js /usr/share/nginx/html/

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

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

The Deployment uses two replicas and exposes container port 80. Readiness and liveness probes check HTTP path `/`. Resource requests and limits are defined for the container.

Current application resource settings:

```yaml
resources:
  requests:
    cpu: 50m
    memory: 64Mi
  limits:
    cpu: 250m
    memory: 128Mi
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

### 10.3 Apply namespace and deployment

```bash
kubectl apply -f k8s/namespace.yaml
kubectl get namespaces

kubectl apply -f k8s/deployment.yaml
kubectl get deployments -n mcq-lab
kubectl get pods -n mcq-lab -o wide
```

The namespace is `mcq-lab`; the Deployment is `mcq-web` with two desired replicas.

### 10.4 Apply the Service

The Service manifest uses:

- Name: `mcq-web-lb`
- Namespace: `mcq-lab`
- Type: `LoadBalancer`
- Protocol: TCP
- Service port: 80
- Target port: 80 (named `http` in the Pod specification)
- Selector: `app: mcq-web`

Apply and check:

```bash
kubectl apply -f k8s/service.yaml
kubectl get services -n mcq-lab
kubectl get service mcq-web-lb -n mcq-lab --watch
```

When the `EXTERNAL-IP` changes from `<pending>` to an IP address, open:

```text
http://<EXTERNAL-IP>
```

The MCQ application was successfully accessed through the AKS Service's external IP.

> A Kubernetes `LoadBalancer` Service can provision Azure load-balancing and Public IP resources. These resources can incur charges. The Service was used for testing and should be recreated from `k8s/service.yaml` when the lab resumes if it was removed during cost cleanup.

---

## 11. Troubleshooting performed – Pods stuck in Pending

### Symptom

After applying the Deployment, both Pods remained in `Pending` and the Deployment showed `0/2` ready replicas.

### Evidence from Kubernetes events

```text
FailedScheduling
0/1 nodes are available: 1 Insufficient cpu.
```

### Node inspection findings

The node was `Standard_DS2_v2` with 2 vCPUs. Kubernetes reported approximately 1900m allocatable CPU and 1897m CPU requests already allocated to existing system Pods and monitoring components.

The MCQ application requested 50m CPU per Pod. Two replicas therefore needed 100m CPU request, but the node had only about 3m of unreserved allocatable CPU at the time.

Useful commands:

```bash
kubectl get nodes -o wide
kubectl describe node <NODE_NAME>
kubectl get events -n mcq-lab --sort-by=.lastTimestamp
kubectl describe deployment mcq-web -n mcq-lab
kubectl get pods -n mcq-lab -o wide
```

### Resolution

The AKS node pool was scaled from 1 node to 2 nodes using the Azure Portal:

1. Open **Kubernetes services → aks-mcq-lab**.
2. Open **Node pools**.
3. Select the existing system node pool (`agentpool`).
4. Select **Scale node pool**.
5. Change node count from 1 to 2.
6. Apply the change.
7. Wait for the new node to join and become `Ready`.
8. Check the Pods again.

After the node pool was scaled, both MCQ Pods reached `Running` status.

### Learning

Kubernetes scheduling considers a Pod's CPU and memory **requests** against the node's **allocatable** resources. Low actual CPU usage does not guarantee a Pod can be scheduled if the requested CPU capacity is already reserved.

---

## 12. Observability – next project phase

The next phase is to monitor the AKS cluster and MCQ application using Prometheus metrics and Grafana dashboards.

Known observations from the cluster:

- `ama-metrics` components were visible in the `kube-system` namespace, indicating Azure Monitor managed Prometheus collection components were present.
- `ama-logs` components were also visible in `kube-system`.
- Grafana was deployed separately by the learner. It is not being treated as Azure Managed Grafana in this document.
- Prometheus data-source connectivity, metrics availability and dashboard configuration are to be verified and documented in the observability phase.

Planned observability work:

1. Identify the deployed Grafana workload and service.
2. Verify the Prometheus endpoint/data source and authentication/network connectivity.
3. Confirm Kubernetes and container metrics are arriving.
4. Explore PromQL and labels.
5. Build dashboards for cluster, node, namespace, Pod and container health.
6. Add application-level monitoring and alerts.

Potential dashboard panels include:

- Node CPU and memory utilization.
- Node readiness and conditions.
- Pod count by namespace and Pod phase.
- Container CPU and memory usage.
- Pod restarts and readiness.
- Deployment desired vs available replicas.
- Network receive/transmit metrics.
- MCQ application availability and HTTP response behaviour.

> Do not assume that the presence of `ama-metrics` alone proves Grafana is connected or that all desired metrics are available. Verify the data source and query results before documenting a dashboard as complete.

---

## 13. Cost management and shutdown

This is a learning environment. Stop or delete chargeable resources when they are not needed.

### AKS

AKS can be stopped and restarted while preserving the cluster's Kubernetes objects. Use the supported AKS stop/start operation; do not manually stop the AKS-managed VM Scale Set instances.

The AKS Stop operation is available through Azure CLI/PowerShell. From Azure Cloud Shell (Bash), use the actual cluster resource group:

```bash
az aks stop \
  --name aks-mcq-lab \
  --resource-group <AKS_RESOURCE_GROUP>
```

To resume:

```bash
az aks start \
  --name aks-mcq-lab \
  --resource-group <AKS_RESOURCE_GROUP>
```

After starting, verify:

```bash
kubectl get nodes
kubectl get pods -A
```

Allow time for the nodes and workloads to become ready.

### Other resources

| Resource | Cost / cleanup consideration |
|---|---|
| AKS worker nodes | Compute charges while running; stopping AKS deallocates the node compute |
| Managed disks | Can continue to incur storage charges after compute is stopped |
| ACR Basic | Continues to incur registry charges while retained |
| Kubernetes LoadBalancer Service | Can create Azure networking resources and Public IP charges; delete the Service if not needed and recreate it from YAML later |
| Standalone web VMs | Use **Stop** in the VM Overview and confirm **Stopped (deallocated)** |
| NAT Gateway | Continues charging while provisioned; delete if no longer needed |
| Public IPs | Check whether each IP is still associated or needed; delete unused IPs carefully |
| Other Load Balancers | Review rules, frontends and Public IP associations before deleting |

Use **Cost Management + Billing → Cost analysis** to review actual usage. Free credits do not make every Azure resource free.

### Recreate the application Service when resuming

If `mcq-web-lb` was deleted during shutdown, recreate it after AKS is running:

```bash
kubectl apply -f k8s/service.yaml
kubectl get service mcq-web-lb -n mcq-lab --watch
```

A new external IP may be assigned.

---

## 14. Useful commands reference

### AKS / nodes

```bash
kubectl get nodes -o wide
kubectl describe node <NODE_NAME>
kubectl get pods -A
```

### Application namespace and workloads

```bash
kubectl get namespaces
kubectl get deployments -n mcq-lab
kubectl get replicasets -n mcq-lab
kubectl get pods -n mcq-lab -o wide
kubectl get services -n mcq-lab
kubectl get events -n mcq-lab --sort-by=.lastTimestamp
```

### Application logs and inspection

```bash
kubectl logs deployment/mcq-web -n mcq-lab
kubectl describe deployment mcq-web -n mcq-lab
kubectl describe pod <POD_NAME> -n mcq-lab
```

### Scaling

```bash
kubectl scale deployment mcq-web --replicas=3 -n mcq-lab
kubectl get pods -n mcq-lab -o wide
```

### ACR repository and tags

```bash
az acr repository list --name acrmcqlab1 --output table

az acr repository show-tags \
  --name acrmcqlab1 \
  --repository mcq-exam-app \
  --output table
```

---

## 15. Current progress summary

| Area | Status |
|---|---|
| MCQ application source code | Completed |
| GitHub repository upload | Completed |
| ACR creation | Completed |
| Entra App Registration | Completed |
| GitHub OIDC federated credential | Configured |
| ACR push permission for GitHub identity | Assigned |
| GitHub repository secrets | Added |
| GitHub Actions build-and-push workflow | Successful |
| Image visible in ACR | Verified (`mcq-exam-app`) |
| AKS cluster creation | Completed |
| AKS-to-ACR image pull check | Successful |
| Kubernetes namespace and Deployment | Applied |
| Initial CPU scheduling issue | Diagnosed and resolved by scaling node pool from 1 to 2 |
| MCQ Pods | Both reached Running |
| Kubernetes LoadBalancer Service | Created and tested; external website accessible |
| AKS cost-saving shutdown | Performed/planned; verify current power state in Azure before resuming |
| Prometheus / Azure Monitor metrics | Collection components observed; detailed metrics verification pending |
| Self-managed Grafana | Deployed; data-source/dashboard work is next |
| Route Table / UDR | Notes and practical exercise pending |
| Azure Bastion | Notes and practical exercise pending |
| Public DNS delegation / Hostinger domain | Notes covered; real domain setup not performed |

---

## 16. Important security notes

- Do not commit Azure IDs as ordinary source configuration if they are being used as credentials; use GitHub repository secrets for workflow values.
- Never commit passwords, personal access tokens, service-principal secrets or private SSH keys.
- Use OIDC federation instead of long-lived Azure client secrets for GitHub Actions.
- Grant the GitHub identity only the ACR push permission it requires, scoped to the registry/repository as supported by the registry's permission mode.
- Grant AKS only the ACR pull permission it requires.
- Do not expose VM SSH/RDP ports publicly for convenience. Use a secure management path such as Azure Bastion or an approved private connection.
- Review Azure costs before provisioning AKS nodes, Public IPs, Load Balancers, NAT Gateway, Bastion or monitoring resources.

---

## 17. Next learning focus

Continue from the running/stopped AKS lab state by verifying the cluster, Grafana deployment and Prometheus data source. Then build observability dashboards and alerts for the MCQ application and AKS cluster.
