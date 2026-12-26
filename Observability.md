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
