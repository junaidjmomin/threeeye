# Third Eye — AWS Mumbai EKS Production Architecture

**Platform**: Third Eye — AI-Powered Continuous Vendor Risk Intelligence  
**Proposed Deployment Region**: `ap-south-1` (Mumbai); regulatory applicability requires independent review
**Document Type**: Production Architecture Reference (Hackathon POC → Production Blueprint)

> Historical design blueprint, not an implemented or verified production system.
> No deployment, regulatory compliance, availability, isolation, backup recovery,
> or security-control effectiveness is established by this document. Example
> infrastructure and commands require review before use. See the current
> [architecture](architecture.md) and [verification](verification.md) for actual scope.

---

## 1. Architecture Overview

```
                         ┌──────────────────────────────────────────────────────────────┐
                         │            AWS ap-south-1 (Mumbai) — Private VPC             │
                         │                                                              │
  ┌──────────┐  HTTPS    │  ┌─────────┐    ┌──────────────────────────────────────────┐ │
  │  Bank     │──────────┼─▶│ AWS WAF │───▶│         Internal ALB (private)            │ │
  │  Analysts │          │  │ (Layer7)│    └──────────────┬───────────────────────────┘ │
  └──────────┘          │  └─────────┘                   │                             │
                         │                                 │ /api, /ws → backend        │
  ┌──────────┐  HTTPS    │                                 │ /        → frontend        │
  │  CISOs   │──────────┼──────────────────────────────── │                            │
  └──────────┘          │    ┌──────────────────────────── ▼─────────────────────────┐ │
                         │    │            EKS Cluster (private subnets only)         │ │
                         │    │                                                       │ │
                         │    │  ┌─────────────────────────────────────────────────┐ │ │
                         │    │  │  Namespace: thirdeye-production                  │ │ │
                         │    │  │                                                   │ │ │
                         │    │  │  ┌──────────────┐    ┌──────────────┐            │ │ │
                         │    │  │  │ FastAPI Pod  │    │ FastAPI Pod  │  (3 pods)  │ │ │
                         │    │  │  │ (ap-south-1a)│    │ (ap-south-1b)│            │ │ │
                         │    │  │  └──────┬───────┘    └──────┬───────┘            │ │ │
                         │    │  │         │                   │                    │ │ │
                         │    │  │  ┌──────▼───────────────────▼──────┐             │ │ │
                         │    │  │  │     ClusterIP: thirdeye-backend  │             │ │ │
                         │    │  │  └─────────────────────────────────┘             │ │ │
                         │    │  │                                                   │ │ │
                         │    │  │  ┌──────────────┐    ┌──────────────┐            │ │ │
                         │    │  │  │ Celery Score │    │ Celery Alert │  Workers   │ │ │
                         │    │  │  │ (c5.2xl node)│    │ (m5.xl node) │            │ │ │
                         │    │  │  └──────────────┘    └──────────────┘            │ │ │
                         │    │  │                                                   │ │ │
                         │    │  │  ┌──────────────┐    ┌──────────────┐            │ │ │
                         │    │  │  │ React/Nginx  │    │ React/Nginx  │  (2 pods)  │ │ │
                         │    │  │  │  Frontend    │    │  Frontend    │            │ │ │
                         │    │  │  └──────────────┘    └──────────────┘            │ │ │
                         │    │  └─────────────────────────────────────────────────┘ │ │
                         │    └───────────────────────────────────────────────────────┘ │
                         │                                                              │
                         │  ┌────────────────┐  ┌──────────────────┐  ┌─────────────┐  │
                         │  │ RDS Aurora PG  │  │ ElastiCache Redis│  │  S3 Buckets │  │
                         │  │ (Multi-AZ, KMS)│  │ (Cluster mode)   │  │ (Reports +  │  │
                         │  └────────────────┘  └──────────────────┘  │  Models)    │  │
                         │                                              └─────────────┘  │
                         └──────────────────────────────────────────────────────────────┘
```

---

## 2. Network Architecture

### VPC Design
```
VPC CIDR: 10.0.0.0/16

┌─ ap-south-1a ──────────────────────────────┐
│  Private: 10.0.10.0/24  (EKS nodes)        │
│  Private: 10.0.11.0/24  (RDS replica)      │
│  Public:  10.0.0.0/24   (NAT GW)           │
└────────────────────────────────────────────┘

┌─ ap-south-1b ──────────────────────────────┐
│  Private: 10.0.20.0/24  (EKS nodes)        │
│  Private: 10.0.21.0/24  (RDS primary)      │
│  Public:  10.0.1.0/24   (NAT GW)           │
└────────────────────────────────────────────┘

┌─ ap-south-1c ──────────────────────────────┐
│  Private: 10.0.30.0/24  (EKS nodes)        │
│  Private: 10.0.31.0/24  (ElastiCache)      │
└────────────────────────────────────────────┘
```

**Key principles**:
- All EKS nodes in **private subnets** (no public IPs)  
- NAT Gateways in public subnets for outbound-only internet (CVE/news ingestion)  
- Internal ALB — not internet-facing (bank staff access via DirectConnect or VPN)  
- VPC endpoints for S3, ECR, STS, Secrets Manager (traffic stays in AWS backbone)

---

## 3. EKS Cluster Configuration

### Cluster Settings
| Parameter | Value |
|-----------|-------|
| EKS Version | 1.29+ (latest LTS) |
| Cluster endpoint | Private only |
| API server CIDR | Restricted to VPN/DX range |
| CNI | Amazon VPC CNI |
| Node OS | Amazon Linux 2023 |
| Container runtime | containerd |
| IRSA | Enabled (no node-level AWS credentials) |

### Node Groups
| Group | Instance | Count | Use Case |
|-------|----------|-------|----------|
| `thirdeye-general` | m5.xlarge | 3–9 | API, frontend, alert workers |
| `thirdeye-ml` | c5.2xlarge | 1–4 | LightGBM scoring, Celery scoring queue |

### Add-ons
- **AWS Load Balancer Controller** — manages ALB via Kubernetes Ingress
- **External Secrets Operator** — syncs from AWS Secrets Manager → K8s Secrets
- **Cluster Autoscaler** — scales node groups based on pending pods
- **Metrics Server** — powers HPA CPU/memory targets
- **AWS EBS CSI Driver** — persistent volumes for model storage
- **CoreDNS** — cluster-internal service discovery

---

## 4. Kubernetes Workloads

### backend Deployment (FastAPI)
```yaml
# Deployed via: deploy/helm/templates/backend-deployment.yaml
replicas: 3
strategy: RollingUpdate (maxSurge: 1, maxUnavailable: 0)
readinessProbe: GET /health, initialDelay 5s, period 10s
livenessProbe: GET /health, initialDelay 30s, period 30s
topologySpreadConstraints: spread across 3 AZs
resources:
  requests: 500m CPU / 1Gi RAM
  limits: 2000m CPU / 2Gi RAM
```

### Celery Workers
| Queue | Replicas | Node Group | Task Types |
|-------|----------|------------|------------|
| scoring | 3 | thirdeye-ml | rescore_vendor, take_risk_trend_snapshot |
| alerts | 2 | thirdeye-general | process_score_change, process_signal |
| default | 2 | thirdeye-general | generate_playbook, run_compliance_rules |
| beat | 1 | thirdeye-general | Periodic scheduler (singleton — PDB enforced) |

### HPA Configuration
```yaml
# backend HPA
minReplicas: 2
maxReplicas: 12
targetCPUUtilizationPercentage: 65
targetMemoryUtilizationPercentage: 75
# Scales up when API load increases during peak banking hours
```

---

## 5. Data Stores

### PostgreSQL (RDS Aurora Serverless v2)
| Property | Value |
|----------|-------|
| Engine | Aurora PostgreSQL 15 |
| Mode | Multi-AZ (1 writer + 1 reader in ap-south-1b) |
| Instance | db.r6g.xlarge (writer) |
| Encryption | AES-256, KMS CMK `thirdeye/rds` |
| Backups | 7-day automated retention + manual snapshot |
| Password | AWS Secrets Manager (`thirdeye/production/database-url`) |

### Redis (ElastiCache)
| Property | Value |
|----------|-------|
| Engine | Redis 7.x |
| Mode | Cluster mode (3 shards, 1 replica each) |
| Node | cache.r7g.large |
| Encryption | In-transit (TLS) + At-rest |
| Use cases | Celery broker, task results, WebSocket pub/sub |

### S3 Buckets
| Bucket | Purpose | Encryption |
|--------|---------|------------|
| `thirdeye-reports-prod-ap-south-1` | Generated PDF/HTML reports | SSE-KMS |
| `thirdeye-models-prod-ap-south-1` | LightGBM `.pkl` model files | SSE-KMS |
| `thirdeye-alb-logs-prod` | ALB access logs (audit trail) | SSE-S3 |

---

## 6. Security Controls

### Identity & Access
- **IRSA** (IAM Roles for Service Accounts): each K8s ServiceAccount has a scoped IAM role
  - `thirdeye-backend-sa` → S3 (reports + models), Secrets Manager (read-only)
  - `thirdeye-celery-sa` → S3 write (reports), Secrets Manager
- **No IAM Access Keys** stored anywhere in the cluster
- **External Secrets Operator** pulls secrets from AWS Secrets Manager at pod startup

### Network Security
- All pods in private subnets — no direct internet exposure  
- Security Groups at node and pod level (VPC CNI security groups for pods)  
- ALB → Pod communication over TLS within VPC  
- WAFv2 rules: rate limiting, SQL injection, RBI-specific IP allowlisting

### Container Security
```yaml
securityContext:
  runAsNonRoot: true
  runAsUser: 1000
  readOnlyRootFilesystem: true
  allowPrivilegeEscalation: false
  capabilities:
    drop: [ALL]
```

### Secrets Management
```
AWS Secrets Manager (source of truth)
    └─ thirdeye/production/database-url
    └─ thirdeye/production/redis-url
    └─ thirdeye/production/jwt-secret-key
    └─ thirdeye/production/anthropic-api-key
            │
    External Secrets Operator (sync every 1h)
            │
    K8s Secret (thirdeye-production-secrets)
            │
    Pod envFrom → container env vars
```

---

## 7. RBI Compliance Rationale

| Requirement | Implementation |
|-------------|----------------|
| **Data residency** | All data in `ap-south-1` (Mumbai). No cross-region replication. |
| **Encryption at rest** | RDS: KMS CMK. S3: SSE-KMS. ElastiCache: AES-256. |
| **Encryption in transit** | TLS 1.3 on all connections (ALB policy, DB TLS, Redis TLS). |
| **Audit trail** | ALB access logs → S3. CloudTrail for all AWS API calls. Score audit log in PostgreSQL. |
| **Access control** | RBAC via K8s + IRSA. No shared credentials. All secrets in Secrets Manager. |
| **Incident reporting** | CERT-In 6-hour clock managed by application logic. Webhook alerts via CloudWatch + SNS. |
| **Vendor risk monitoring** | Continuous automated scoring via Celery Beat (6-hour cycles). |

---

## 8. Phase 2 Feature Deployment

### Digital Twin (NetworkX)
- Dependency graph loaded from JSON at startup — **zero DB dependency**
- `GET /api/v1/digital-twin/simulate/{vendor_id}` is stateless — safe to run under HPA
- No additional infrastructure required

### Predictive Risk (LightGBM)
- Model file (`vendor_failure_model.pkl`) stored in `thirdeye-models-prod-ap-south-1` S3 bucket
- Downloaded to pod at startup via init container:
  ```yaml
  initContainers:
    - name: download-model
      image: amazon/aws-cli
      command: ["aws", "s3", "cp",
        "s3://thirdeye-models-prod-ap-south-1/vendor_failure_model.pkl",
        "/app/ml/predictive_failure/vendor_failure_model.pkl"]
      volumeMounts:
        - name: model-storage
          mountPath: /app/ml/predictive_failure
  ```
- ML workers pinned to `thirdeye-ml` node group (c5.2xlarge, 8 vCPU / 16 GB RAM)

---

## 9. Deployment Procedure

### Prerequisites
```bash
# Configure kubectl for EKS
aws eks update-kubeconfig --region ap-south-1 --name thirdeye-production

# Install External Secrets Operator
helm repo add external-secrets https://charts.external-secrets.io
helm install external-secrets external-secrets/external-secrets -n external-secrets --create-namespace

# Install AWS Load Balancer Controller
helm repo add eks https://aws.github.io/eks-charts
helm install aws-load-balancer-controller eks/aws-load-balancer-controller \
  -n kube-system --set clusterName=thirdeye-production
```

### Deploy Third Eye
```bash
# Lint chart first
helm lint deploy/helm/ -f deploy/helm/values-production.yaml

# Dry run
helm upgrade --install thirdeye deploy/helm/ \
  -f deploy/helm/values-production.yaml \
  -n thirdeye-production --create-namespace --dry-run

# Deploy
helm upgrade --install thirdeye deploy/helm/ \
  -f deploy/helm/values-production.yaml \
  -n thirdeye-production --create-namespace \
  --wait --timeout 10m

# Verify
kubectl get pods -n thirdeye-production
kubectl get hpa -n thirdeye-production
kubectl get ingress -n thirdeye-production
```

### Roll Back
```bash
# List releases
helm history thirdeye -n thirdeye-production

# Roll back to previous revision
helm rollback thirdeye -n thirdeye-production
```

---

## 10. Monitoring & Alerting

| Component | Tool | Alert Condition |
|-----------|------|-----------------|
| Pod health | CloudWatch Container Insights | Pod restart count > 3 in 5 min |
| API latency | CloudWatch + ALB metrics | P99 > 2s |
| Celery queue depth | CloudWatch (Redis metric) | Queue depth > 50 |
| RDS CPU | CloudWatch RDS | CPU > 75% for 5 min |
| Disk | CloudWatch RDS | Storage < 10 GB free |
| CERT-In clock | Application WebSocket | Activated for any vendor |
| LightGBM model drift | Custom metric | Monthly retrain trigger |

---

## 11. Local Development (Zero-Config Mode)

For development and hackathon demos, Third Eye runs without Docker:

```bash
# Backend (SQLite, no Redis, no PostgreSQL)
cd backend
pip install -r requirements.txt
python -m alembic upgrade head
python -m scripts.seed
uvicorn app.main:app --reload --port 8000

# Train ML model (one-time)
python -m ml.predictive_failure.train_model

# Frontend
cd vendor-guardian
npm install
npm run dev
```

See [README.md](../README.md) for full setup instructions.

---

*Document generated for Third Eye Hackathon POC — AWS Mumbai EKS Production Blueprint*  
*For production deployment, replace all `PLACEHOLDER` values and use immutable image tags.*
