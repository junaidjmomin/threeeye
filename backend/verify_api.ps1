$token = (Invoke-RestMethod -Uri "http://localhost:8000/api/v1/auth/login" -Method POST -ContentType "application/json" -Body '{"email":"admin@thirdeye.io","password":"thirdeye_admin"}' -ErrorAction Stop).access_token
$h = @{Authorization="Bearer $token"}

Write-Host "=== LIVE API VERIFICATION ==="
Write-Host ""

# DT-1: Vendors
Write-Host "[DT-1] GET /digital-twin/vendors"
$vendors = Invoke-RestMethod -Uri "http://localhost:8000/api/v1/digital-twin/vendors" -Headers $h
$cnt = $vendors.Count
Write-Host "  -> count=$cnt, first=$($vendors[0].id)"
Write-Host "  -> STATUS: $(if ($cnt -ge 5) { 'PASS' } else { 'FAIL' })"
Write-Host ""

# DT-2: Graph
Write-Host "[DT-2] GET /digital-twin/graph"
$graph = Invoke-RestMethod -Uri "http://localhost:8000/api/v1/digital-twin/graph" -Headers $h
$nc = $graph.nodes.Count; $ec = $graph.edges.Count
Write-Host "  -> nodes=$nc, edges=$ec"
Write-Host "  -> node[0]: id=$($graph.nodes[0].id), type=$($graph.nodes[0].type), criticality=$($graph.nodes[0].criticality)"
Write-Host "  -> edge[0]: source=$($graph.edges[0].source), target=$($graph.edges[0].target), weight=$($graph.edges[0].weight)"
Write-Host "  -> STATUS: $(if ($nc -ge 10 -and $ec -ge 5) { 'PASS' } else { 'FAIL' })"
Write-Host ""

# DT-3: Simulate all vendors
Write-Host "[DT-3] GET /digital-twin/simulate for each vendor"
$all_pass = $true
foreach ($v in $vendors) {
    $vid = $v.id
    $sim = Invoke-RestMethod -Uri "http://localhost:8000/api/v1/digital-twin/simulate/$vid" -Headers $h
    $valid = ($sim.blast_radius -in @("LOW","MEDIUM","HIGH","CRITICAL")) -and ($sim.criticality_score -ge 0) -and ($sim.criticality_score -le 100)
    if (-not $valid) { $all_pass = $false }
    $br = $sim.blast_radius; $cs = $sim.criticality_score; $na = $sim.total_nodes_affected; $ph = $sim.propagation_hops; $deg = $sim.estimated_operational_degradation
    $ci = $sim.regulatory_exposure.cert_in_risk; $dp = $sim.regulatory_exposure.dpdp_impact; $rbi = $sim.regulatory_exposure.rbi_reporting_risk
    Write-Host "  -> $vid : blast=$br score=$cs nodes=$na hops=$ph deg=$deg CERT-In=$ci DPDP=$dp RBI=$rbi => $(if ($valid) { 'PASS' } else { 'FAIL' })"
}
Write-Host "  -> ALL_VENDORS STATUS: $(if ($all_pass) { 'PASS' } else { 'FAIL' })"
Write-Host ""

# PR-1: Top vendors
Write-Host "[PR-1] GET /predictive-risk/top-vendors"
$top = Invoke-RestMethod -Uri "http://localhost:8000/api/v1/predictive-risk/top-vendors" -Headers $h
Write-Host "  -> count=$($top.Count), model=$($top[0].model_used)"
$all_valid = $true
foreach ($v in $top) {
    $fp = $v.failure_probability; $band = $v.projected_risk_band; $conf = $v.confidence_score
    $valid = ($fp -ge 0) -and ($fp -le 1) -and ($band -in @("STABLE","WATCH","HIGH","CRITICAL"))
    if (-not $valid) { $all_valid = $false }
    Write-Host "  -> $($v.vendor): prob=$fp band=$band conf=$conf factors=$($v.top_risk_factors.Count) => $(if ($valid) { 'PASS' } else { 'FAIL' })"
}
Write-Host "  -> STATUS: $(if ($all_valid) { 'PASS' } else { 'FAIL' })"
Write-Host ""

# Check sorting
$sorted = $true
for ($i = 0; $i -lt $top.Count - 1; $i++) {
    if ($top[$i].failure_probability -lt $top[$i+1].failure_probability) { $sorted = $false }
}
Write-Host "  -> Sorted by failure_probability desc: $(if ($sorted) { 'PASS' } else { 'FAIL' })"
Write-Host ""

# PR-2: Forecast for multiple vendors
Write-Host "[PR-2] GET /predictive-risk/forecast/{vendor_id}"
$forecast_ids = @("acme_payments", "techserve_infra", "payswitch", "auditpro")
foreach ($fid in $forecast_ids) {
    $fc = Invoke-RestMethod -Uri "http://localhost:8000/api/v1/predictive-risk/forecast/$fid" -Headers $h
    $mc = $fc.monthly_forecast.Count
    $td = $fc.trend_direction
    $cb = $fc.current_risk_band
    $valid = ($mc -eq 12) -and ($td -in @("IMPROVING","STABLE","DETERIORATING")) -and ($cb -in @("STABLE","WATCH","HIGH","CRITICAL"))
    # Check no NaN probabilities
    $nan_found = $false
    foreach ($m in $fc.monthly_forecast) {
        if ($null -eq $m.failure_probability -or $m.failure_probability -lt 0 -or $m.failure_probability -gt 1) { $nan_found = $true }
    }
    Write-Host "  -> $fid : months=$mc trend=$td band=$cb nan_in_probs=$nan_found => $(if ($valid -and -not $nan_found) { 'PASS' } else { 'FAIL' })"
}
Write-Host ""

# PR-3: POST analyze
Write-Host "[PR-3] POST /predictive-risk/analyze"
$body = @{
    vendor_name = "Verify Test Corp"
    sla_score = 30.0
    cybersecurity_score = 25.0
    incident_count = 15
    financial_health = 35.0
    compliance_score = 28.0
    downtime_hours = 60.0
    regulatory_flags = 5
    patching_delay_days = 55
    audit_findings = 8
    risk_trend = -0.7
    vendor_tier = "material"
    previous_incidents = 18
} | ConvertTo-Json
$analyze = Invoke-RestMethod -Uri "http://localhost:8000/api/v1/predictive-risk/analyze" -Method POST -Headers $h -ContentType "application/json" -Body $body
$fp = $analyze.failure_probability; $band = $analyze.projected_risk_band; $conf = $analyze.confidence_score; $mu = $analyze.model_used
$fc_count = $analyze.top_risk_factors.Count
$valid_analyze = ($fp -ge 0) -and ($fp -le 1) -and ($band -in @("STABLE","WATCH","HIGH","CRITICAL")) -and ($fc_count -ge 1)
Write-Host "  -> vendor=$($analyze.vendor)"
Write-Host "  -> failure_probability=$fp projected_risk_band=$band confidence=$conf model=$mu"
Write-Host "  -> risk_factors count=$fc_count"
Write-Host "  -> factor[0]: $($analyze.top_risk_factors[0])"
Write-Host "  -> narrative: $($analyze.risk_narrative.Substring(0, [Math]::Min(80, $analyze.risk_narrative.Length)))..."
Write-Host "  -> STATUS: $(if ($valid_analyze) { 'PASS' } else { 'FAIL' })"
Write-Host ""

# Error handling
Write-Host "[ERR-1] /digital-twin/simulate/nonexistent => expect 404"
try {
    Invoke-RestMethod -Uri "http://localhost:8000/api/v1/digital-twin/simulate/nonexistent_xyz" -Headers $h
    Write-Host "  -> FAIL (no error raised)"
} catch {
    $status = $_.Exception.Response.StatusCode.value__
    Write-Host "  -> HTTP $status => $(if ($status -eq 404) { 'PASS' } else { 'FAIL (expected 404, got ' + $status + ')' })"
}

Write-Host "[ERR-2] /predictive-risk/forecast/nonexistent => expect 404"
try {
    Invoke-RestMethod -Uri "http://localhost:8000/api/v1/predictive-risk/forecast/nonexistent_xyz" -Headers $h
    Write-Host "  -> FAIL (no error raised)"
} catch {
    $status = $_.Exception.Response.StatusCode.value__
    Write-Host "  -> HTTP $status => $(if ($status -eq 404) { 'PASS' } else { 'FAIL (expected 404, got ' + $status + ')' })"
}

Write-Host ""
Write-Host "=== API VERIFICATION COMPLETE ==="
