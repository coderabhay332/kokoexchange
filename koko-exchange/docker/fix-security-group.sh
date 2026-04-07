#!/bin/bash
# Automated fix for AWS Security Group to allow API access on port 3000

set -e

echo "🔧 AWS Security Group Fix Script"
echo "================================="
echo ""

# Check if AWS CLI is installed
if ! command -v aws &> /dev/null; then
    echo "❌ AWS CLI is not installed"
    echo "Install it from: https://aws.amazon.com/cli/"
    exit 1
fi

# Check AWS credentials
if ! aws sts get-caller-identity &> /dev/null; then
    echo "❌ AWS credentials not configured"
    echo "Run: aws configure"
    exit 1
fi

# Get instance metadata
echo "📡 Fetching instance information..."
INSTANCE_ID=$(curl -s http://169.254.169.254/latest/meta-data/instance-id)
PUBLIC_IP=$(curl -s http://169.254.169.254/latest/meta-data/public-ipv4)
REGION=$(curl -s http://169.254.169.254/latest/meta-data/placement/region)

echo "Instance ID: $INSTANCE_ID"
echo "Public IP: $PUBLIC_IP"
echo "Region: $REGION"
echo ""

# Get security group ID
SG_ID=$(aws ec2 describe-instances \
    --region $REGION \
    --instance-ids $INSTANCE_ID \
    --query 'Reservations[0].Instances[0].SecurityGroups[0].GroupId' \
    --output text)

SG_NAME=$(aws ec2 describe-instances \
    --region $REGION \
    --instance-ids $INSTANCE_ID \
    --query 'Reservations[0].Instances[0].SecurityGroups[0].GroupName' \
    --output text)

echo "Security Group: $SG_NAME ($SG_ID)"
echo ""

# Check if port 3000 rule already exists
echo "🔍 Checking for existing port 3000 rule..."
EXISTING_RULE=$(aws ec2 describe-security-groups \
    --region $REGION \
    --group-ids $SG_ID \
    --query "SecurityGroups[0].IpPermissions[?FromPort==\`3000\` && ToPort==\`3000\`]" \
    --output text)

if [ -n "$EXISTING_RULE" ]; then
    echo "✅ Port 3000 rule already exists"
    echo ""
    echo "Existing rule:"
    echo "$EXISTING_RULE"
    echo ""
    
    echo "🧪 Testing API accessibility..."
    sleep 2
    if curl -m 5 "http://$PUBLIC_IP:3000/health" &> /dev/null; then
        echo "✅ API is accessible from external IP!"
    else
        echo "⚠️  Port is open but API may not be responding"
        echo "   Check docker logs: docker compose logs api"
    fi
    exit 0
fi

# Add the rule
echo "➕ Adding port 3000 rule to security group..."
if aws ec2 authorize-security-group-ingress \
    --region $REGION \
    --group-id $SG_ID \
    --ip-permissions IpProtocol=tcp,FromPort=3000,ToPort=3000,IpRanges='[{CidrIp=0.0.0.0/0,Description=API Access}]'; then
    echo "✅ Successfully added port 3000 rule"
else
    echo "❌ Failed to add security group rule"
    exit 1
fi

echo ""
echo "⏳ Waiting for rule to propagate (5 seconds)..."
sleep 5

# Test the connection
echo "🧪 Testing API accessibility..."
if curl -m 5 "http://$PUBLIC_IP:3000/health" &> /dev/null; then
    echo "✅ API is now accessible from external IP!"
    echo ""
    echo "Test it yourself:"
    echo "  curl http://$PUBLIC_IP:3000/health"
    echo "  curl http://$PUBLIC_IP:3000/api/v1/tickers"
else
    echo "⚠️  Rule added but API not responding yet"
    echo "   This may take a few more seconds to propagate"
    echo "   Or check if the API container is running: docker compose ps"
fi

echo ""
echo "📝 Security considerations:"
echo "   - You opened port 3000 to the world (0.0.0.0/0)"
echo "   - Consider restricting to specific IPs for production"
echo "   - Example: CidrIp=1.2.3.4/32 (your IP only)"
echo ""
echo "   To restrict later:"
echo "   aws ec2 revoke-security-group-ingress \\"
echo "     --group-id $SG_ID \\"
echo "     --protocol tcp --port 3000 --cidr 0.0.0.0/0"
echo ""
echo "   aws ec2 authorize-security-group-ingress \\"
echo "     --group-id $SG_ID \\"
echo "     --ip-permissions IpProtocol=tcp,FromPort=3000,ToPort=3000,IpRanges='[{CidrIp=YOUR_IP/32,Description=Your IP}]'"

