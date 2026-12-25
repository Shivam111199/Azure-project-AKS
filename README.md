# Azure MCQ Exam App – Docker and AKS Lab

A small static multiple-choice quiz application used to practise the container workflow: source code → Docker image → Docker Hub → AKS Deployment → Kubernetes Service.

## Project files

- `index.html` – page structure
- `styles.css` – page styling
- `app.js` – quiz questions, answer selection, scoring and retake behavior
- `Dockerfile` – packages the static site into an Nginx container
- `k8s/namespace.yaml` – creates an isolated Kubernetes namespace
- `k8s/deployment.yaml` – runs two application replicas with probes and resource requests/limits
- `k8s/service.yaml` – exposes the Pods through an Azure LoadBalancer Service

## Run locally without Docker

Open `index.html` in a browser, or use the VS Code Live Server extension.

## Build and test with Docker (PowerShell)

Run these commands from this project folder. Replace `YOUR_DOCKERHUB_USERNAME` with your Docker Hub username.

```powershell
docker version
docker build -t YOUR_DOCKERHUB_USERNAME/azure-mcq-app:v1 .
docker run --name azure-mcq-local -d -p 8080:80 YOUR_DOCKERHUB_USERNAME/azure-mcq-app:v1
```

Open `http://localhost:8080` in your browser.

Check the container and logs:

```powershell
docker ps
docker logs azure-mcq-local
```

Stop and remove the local container:

```powershell
docker stop azure-mcq-local
docker rm azure-mcq-local
```

## Push to Docker Hub

Create a **public** repository named `azure-mcq-app` on Docker Hub for this beginner lab. Then run:

```powershell
docker login
docker push YOUR_DOCKERHUB_USERNAME/azure-mcq-app:v1
```

Do not put your Docker Hub password or access token in source files. Use `docker login` interactively.

## Deploy to AKS (after cluster access is configured)

First replace `DOCKERHUB_USERNAME` in `k8s/deployment.yaml` with your Docker Hub username. Then connect `kubectl` to your AKS cluster and run:

```powershell
kubectl get nodes
kubectl apply -f .\k8s\namespace.yaml
kubectl apply -f .\k8s\deployment.yaml
kubectl apply -f .\k8s\service.yaml
```

Check deployment status:

```powershell
kubectl get pods -n mcq-lab -o wide
kubectl get deployment -n mcq-lab
kubectl get service -n mcq-lab
kubectl describe pods -n mcq-lab
```

The `LoadBalancer` Service provisions an Azure load-balancing endpoint. Wait for its external IP:

```powershell
kubectl get service mcq-web-lb -n mcq-lab --watch
```

Open `http://<EXTERNAL-IP>` once the external IP appears. Azure networking and load-balancer resources can incur charges; remove the Service and cluster resources when finished if they are no longer needed.

## Useful cleanup commands

```powershell
kubectl delete -f .\k8s\service.yaml
kubectl delete -f .\k8s\deployment.yaml
kubectl delete -f .\k8s\namespace.yaml
```

Delete the Kubernetes Service first so Azure can clean up its provisioned load-balancing resources.
