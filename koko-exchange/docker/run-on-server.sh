#!/bin/bash
# Simple script to open AWS Security Group port 3000
# Run this on your EC2 server

echo "Getting instance information..."
INSTANCE_ID=$(curl -s http://169.254.169.254/latest/meta-data/instance-id)
REGION=$(curl -s http://169.254.169.254/latest/meta-data/placement/region)
SG_ID=$(aws ec2 describe-instances \
    --instance-ids $INSTANCE_ID \
    --region $REGION \
    --query 'Reservations[0].Instances[0].SecurityGroups[0].GroupId' \
    --output text)

echo "Instance ID: $INSTANCE_ID"
echo "Security Group ID: $SG_ID"

echo ""
echo "Opening port 3000..."

aws ec2 authorize-security-group-ingress \
    --group-id $SG_ID \
    --region $REGION \
    --protocol tcp \
    --port 3000 \
    --cidr 0.0.0.0/0

echo ""
echo "Done! Port 3000 is now open."
echo "Test it: curl http://3.84.244.161:3000/health"


