"""Helm/K8s structural validation for Third Eye Phase 2."""
import re
import os
import sys
import yaml

print("=== HELM TEMPLATE STRUCTURAL VALIDATION ===")
print()

template_dir = "deploy/helm/templates"
values_prod_path = "deploy/helm/values-production.yaml"
errors = []
warnings = []

# Read all template files
templates = {}
for fname in os.listdir(template_dir):
    fpath = os.path.join(template_dir, fname)
    with open(fpath) as f:
        templates[fname] = f.read()

print(f"Templates found: {sorted(templates.keys())}")
print()

# 1. Required Kubernetes resource kinds
required_kinds = ["Deployment", "Service", "Ingress", "HorizontalPodAutoscaler", "ConfigMap"]
for kind in required_kinds:
    found = any(f"kind: {kind}" in content for content in templates.values())
    if found:
        fname = next(k for k, v in templates.items() if f"kind: {kind}" in v)
        print(f"  PASS  kind: {kind} found in {fname}")
    else:
        print(f"  FAIL  kind: {kind} NOT found in any template")
        errors.append(f"Missing kind: {kind}")

print()

# 2. Ingress references backend + frontend
ingress_content = templates.get("ingress.yaml", "")
if "backend" in ingress_content.lower() or "frontend" in ingress_content.lower():
    print("  PASS  Ingress references backend/frontend services")
else:
    print("  WARN  Ingress does not explicitly reference backend/frontend")
    warnings.append("Ingress service refs ambiguous")

# 3. HPA targets Deployment
hpa_content = templates.get("backend-hpa.yaml", "")
if "Deployment" in hpa_content:
    print("  PASS  HPA scaleTargetRef kind=Deployment")
else:
    print("  WARN  HPA scaleTargetRef kind not confirmed as Deployment")
    warnings.append("HPA target kind")

# 4. Validate production values.yaml
print()
print("--- values-production.yaml structure ---")
with open(values_prod_path) as f:
    prod_vals = yaml.safe_load(f)

required_prod_keys = ["namespace", "replicaCount", "autoscaling", "resources", "ingress", "env"]
for key in required_prod_keys:
    if key in prod_vals:
        print(f"  PASS  has key: {key}")
    else:
        print(f"  FAIL  missing key: {key}")
        errors.append(f"Missing production key: {key}")

# 5. Replica counts
rc = prod_vals.get("replicaCount", {})
print()
print("--- Replica counts ---")
for svc, count in rc.items():
    if isinstance(count, int) and count >= 1:
        print(f"  PASS  replicaCount.{svc} = {count}")
    else:
        print(f"  FAIL  replicaCount.{svc} = {count} (invalid)")
        errors.append(f"Invalid replica count: {svc}={count}")

# 6. Autoscaling
auto = prod_vals.get("autoscaling", {})
print()
print("--- Autoscaling ---")
enabled = auto.get("enabled", False)
min_r = auto.get("minReplicas", 0)
max_r = auto.get("maxReplicas", 0)
cpu_t = auto.get("targetCPUUtilizationPercentage", 0)
if enabled and min_r >= 1 and max_r >= min_r and 10 <= cpu_t <= 95:
    print(f"  PASS  autoscaling enabled={enabled} minReplicas={min_r} maxReplicas={max_r} cpu={cpu_t}%")
else:
    print(f"  FAIL  autoscaling config invalid: {auto}")
    errors.append("autoscaling config invalid")

# 7. Phase 2 env vars
env = prod_vals.get("env", {})
print()
print("--- Phase 2 env vars ---")
p2_vars = ["DIGITAL_TWIN_ENABLED", "PREDICTIVE_RISK_ENABLED", "LIGHTGBM_MODEL_PATH"]
for var in p2_vars:
    if var in env:
        print(f"  PASS  env.{var} = {env[var]}")
    else:
        print(f"  FAIL  env.{var} not in values-production.yaml")
        errors.append(f"Missing Phase 2 env var: {var}")

# 8. Security context
sc = prod_vals.get("securityContext", {})
print()
print("--- Security context ---")
if sc.get("runAsNonRoot") and sc.get("allowPrivilegeEscalation") is False:
    print(f"  PASS  securityContext runAsNonRoot=True, noPrivEsc=True")
else:
    print(f"  WARN  securityContext may be missing runAsNonRoot or allowPrivilegeEscalation=false")
    warnings.append("securityContext incomplete")

# 9. AWS section
aws = prod_vals.get("aws", {})
print()
print("--- AWS section ---")
for aws_key in ["region", "rds", "elasticache", "s3", "eks"]:
    if aws_key in aws:
        print(f"  PASS  aws.{aws_key} present")
    else:
        print(f"  WARN  aws.{aws_key} not in values-production.yaml")
        warnings.append(f"aws.{aws_key} missing")

# 10. PodDisruptionBudget
pdb = prod_vals.get("podDisruptionBudget", {})
print()
print("--- Pod Disruption Budget ---")
if pdb:
    for svc, config in pdb.items():
        print(f"  PASS  podDisruptionBudget.{svc} = {config}")
else:
    print("  WARN  no podDisruptionBudget defined in production values")
    warnings.append("No PDB defined")

# 11. Docs
print()
print("--- Documentation ---")
docs_path = "docs/eks-production-architecture.md"
if os.path.exists(docs_path):
    size = os.path.getsize(docs_path) // 1024
    print(f"  PASS  docs/eks-production-architecture.md exists ({size}KB)")
    with open(docs_path, encoding="utf-8") as f:
        doc = f.read()
    expected_sections = [
        "AWS ap-south-1",
        "VPC",
        "RBI",
        "Deployment Procedure",
        "Security Controls",
        "EKS Cluster Configuration",
        "Phase 2",
        "Monitoring",
    ]
    for sec in expected_sections:
        if sec in doc:
            print(f"  PASS    Section: '{sec}'")
        else:
            print(f"  WARN    Section not found: '{sec}'")
            warnings.append(f"Docs missing section: {sec}")
else:
    print(f"  FAIL  docs/eks-production-architecture.md NOT FOUND")
    errors.append("EKS docs missing")

# 12. Duplicate name detection across templates
print()
print("--- Duplicate resource name check ---")
all_names = []
for fname, content in templates.items():
    # Find Helm-style names (not template variables)
    literal_names = re.findall(r'name:\s+(thirdeye-\S+)', content)
    all_names.extend([(fname, n) for n in literal_names])

seen = {}
dups = []
for fname, name in all_names:
    if name in seen and seen[name] != fname:
        dups.append((name, seen[name], fname))
    seen[name] = fname

if not dups:
    print("  PASS  No duplicate literal resource names found")
else:
    for name, f1, f2 in dups:
        print(f"  WARN  Name '{name}' appears in both {f1} and {f2}")
        warnings.append(f"Possible duplicate: {name}")

# Summary
print()
print("=" * 60)
print(f"HELM/K8S SUMMARY: {len(errors)} errors, {len(warnings)} warnings")
if errors:
    print("ERRORS (must fix):")
    for e in errors:
        print(f"  - {e}")
if warnings:
    print("WARNINGS (review):")
    for w in warnings:
        print(f"  - {w}")
if not errors:
    print("STATUS: PASS")
