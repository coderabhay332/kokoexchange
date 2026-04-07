# PowerShell script to fix AWS Security Group for API access
# Run this on your EC2 instance (Windows)

Write-Host "🔧 AWS Security Group Fix Script (PowerShell)" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""

# Check if AWS CLI is installed
try {
    $awsVersion = aws --version 2>&1
    Write-Host "✅ AWS CLI found: $awsVersion" -ForegroundColor Green
} catch {
    Write-Host "❌ AWS CLI is not installed" -ForegroundColor Red
    Write-Host "Install it from: https://aws.amazon.com/cli/" -ForegroundColor Yellow
    exit 1
}

# Check AWS credentials
try {
    $identity = aws sts get-caller-identity 2>&1
    Write-Host "✅ AWS credentials configured" -ForegroundColor Green
} catch {
    Write-Host "❌ AWS credentials not configured" -ForegroundColor Red
    Write-Host "Run: aws configure" -ForegroundColor Yellow
    exit 1
}

# Get instance metadata
Write-Host "📡 Fetching instance information..." -ForegroundColor Cyan
try {
    $instanceId = (Invoke-WebRequest -Uri "http://169.254.169.254/latest/meta-data/instance-id" -UseBasicParsing).Content
    $publicIp = (Invoke-WebRequest -Uri "http://169.254.169.254/latest/meta-data/public-ipv4" -UseBasicParsing).Content
    $region = (Invoke-WebRequest -Uri "http://169.254.169.254/latest/meta-data/placement/region" -UseBasicParsing).Content
    
    Write-Host "Instance ID: $instanceId" -ForegroundColor White
    Write-Host "Public IP: $publicIp" -ForegroundColor White
    Write-Host "Region: $region" -ForegroundColor White
    Write-Host ""
} catch {
    Write-Host "❌ Not running on EC2 or metadata service not accessible" -ForegroundColor Red
    exit 1
}

# Get security group ID
Write-Host "📋 Getting security group information..." -ForegroundColor Cyan
$sgInfo = aws ec2 describe-instances `
    --region $region `
    --instance-ids $instanceId `
    --query 'Reservations[0].Instances[0].SecurityGroups[0]' `
    --output json | ConvertFrom-Json

$sgId = $sgInfo.GroupId
$sgName = $sgInfo.GroupName

Write-Host "Security Group: $sgName ($sgId)" -ForegroundColor White
Write-Host ""

# Check if port 3000 rule exists
Write-Host "🔍 Checking for existing port 3000 rule..." -ForegroundColor Cyan
$existingRules = aws ec2 describe-security-groups `
    --region $region `
    --group-ids $sgId `
    --query "SecurityGroups[0].IpPermissions[?FromPort==\`3000\` && ToPort==\`3000\`]" `
    --output json | ConvertFrom-Json

if ($existingRules -and $existingRules.Count -gt 0) {
    Write-Host "✅ Port 3000 rule already exists" -ForegroundColor Green
    Write-Host ""
    Write-Host "Existing rule:" -ForegroundColor Yellow
    Write-Host ($existingRules | ConvertTo-Json -Depth 5)
    Write-Host ""
    
    Write-Host "🧪 Testing API accessibility..." -ForegroundColor Cyan
    Start-Sleep -Seconds 2
    try {
        $response = Invoke-WebRequest -Uri "http://${publicIp}:3000/health" -TimeoutSec 5 -UseBasicParsing
        Write-Host "✅ API is accessible from external IP!" -ForegroundColor Green
    } catch {
        Write-Host "⚠️  Port is open but API may not be responding" -ForegroundColor Yellow
        Write-Host "   Check docker logs: docker compose logs api" -ForegroundColor Yellow
    }
    exit 0
}

# Add the rule
Write-Host "➕ Adding port 3000 rule to security group..." -ForegroundColor Cyan
try {
    aws ec2 authorize-security-group-ingress `
        --region $region `
        --group-id $sgId `
        --ip-permissions "IpProtocol=tcp,FromPort=3000,ToPort=3000,IpRanges=[{CidrIp=0.0.0.0/0,Description=API Access}]" `
        --output json | Out-Null
    
    Write-Host "✅ Successfully added port 3000 rule" -ForegroundColor Green
} catch {
    $errorDetails = $_.Exception.Message
    if ($errorDetails -like "*already exists*" -or $errorDetails -like "*Duplicate*") {
        Write-Host "✅ Port 3000 rule already exists" -ForegroundColor Green
    } else {
        Write-Host "❌ Failed to add security group rule" -ForegroundColor Red
        Write-Host "Error: $errorDetails" -ForegroundColor Red
        exit 1
    }
}

Write-Host ""
Write-Host "⏳ Waiting for rule to propagate (5 seconds)..." -ForegroundColor Cyan
Start-Sleep -Seconds 5

# Test the connection
Write-Host "🧪 Testing API accessibility..." -ForegroundColor Cyan
try {
    $response = Invoke-WebRequest -Uri "http://${publicIp}:3000/health" -TimeoutSec 5 -UseBasicParsing
    Write-Host "✅ API is now accessible from external IP!" -ForegroundColor Green
    Write-Host ""
    Write-Host "Test it yourself:" -ForegroundColor Yellow
    Write-Host "  curl http://$publicIp`:3000/health" -ForegroundColor Cyan
    Write-Host "  curl http://$publicIp`:3000/api/v1/tickers" -ForegroundColor Cyan
} catch {
    Write-Host "⚠️  Rule added but API not responding yet" -ForegroundColor Yellow
    Write-Host "   This may take a few more seconds to propagate" -ForegroundColor Yellow
    Write-Host "   Or check if the API container is running: docker compose ps" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "📝 Security considerations:" -ForegroundColor Yellow
Write-Host "   You opened port 3000 to the world (0.0.0.0/0)" -ForegroundColor Yellow
Write-Host "   Consider restricting to specific IPs for production" -ForegroundColor Yellow
Write-Host "   See docker/README-TROUBLESHOOTING.md for details" -ForegroundColor Cyan

