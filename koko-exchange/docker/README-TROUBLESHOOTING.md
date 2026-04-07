# Troubleshooting API Accessibility Issues

## Issue: Cannot access API from external IP

### Problem
You cannot access `http://<external-ip>:3000/api/v1/tickers` from outside the server.

### Diagnosis Results
✅ API server is running inside container  
✅ API server is listening on `0.0.0.0:3000`  
✅ Health endpoint `/health` works  
✅ Ticker endpoint works inside container  
❌ External access blocked at network/firewall level

### Root Cause
**AWS Security Group** is blocking incoming traffic on port 3000.

### Solution: Open Port 3000 in AWS Security Group

#### Option 1: AWS Console (GUI)
1. Log into AWS Console
2. Go to **EC2** → **Instances**
3. Find your instance (EC2-3-84-244-161)
4. Select the instance → **Security** tab → Click on security group name
5. Click **Edit inbound rules**
6. Add new rule:
   - **Type**: Custom TCP
   - **Port**: 3000
   - **Source**: 0.0.0.0/0 (or restrict to your IP for security)
   - **Description**: API Access
7. Click **Save rules**

#### Option 2: AWS CLI (Command Line)
```bash
# First, get your security group ID
aws ec2 describe-instances \
  --instance-ids i-<your-instance-id> \
  --query 'Reservations[0].Instances[0].SecurityGroups[0].GroupId' \
  --output text

# Add rule (replace sg-xxxxx with your security group ID)
aws ec2 authorize-security-group-ingress \
  --group-id sg-xxxxx \
  --protocol tcp \
  --port 3000 \
  --cidr 0.0.0.0/0
```

#### Option 3: Using Docker on the Server
If you're SSH'd into the EC2 instance, you can verify the fix:

```bash
# From inside the server, test external access
curl http://3.84.244.161:3000/health
curl http://3.84.244.161:3000/api/v1/tickers
```

### Alternative: Use SSH Tunnel (Quick Workaround)
If you can't modify security groups immediately, use SSH port forwarding:

```bash
# On your local machine
ssh -L 3000:localhost:3000 user@3.84.244.161

# Then access via
curl http://localhost:3000/api/v1/tickers
```

### Additional Fixes Applied
The following improvements were made to the API:

1. ✅ **Server Binding**: Changed from default to explicitly bind to `0.0.0.0:3000`
2. ✅ **Network Timeouts**: Added 5-second timeout to prevent hanging on external API calls
3. ✅ **Health Check**: Added `/health` endpoint for monitoring

### Testing Checklist
After opening the security group, test:

```bash
# Test health endpoint
curl http://3.84.244.161:3000/health
# Expected: {"status":"ok","timestamp":"..."}

# Test ticker endpoint
curl http://3.84.244.161:3000/api/v1/tickers | head -c 200
# Expected: [{"symbol":"SOL_USDC",...}

# Test from different locations
# - From your local machine
# - From another server
# - From mobile network
```

### Port Mappings
Current Docker port mappings:
- **API**: `0.0.0.0:3000->3000/tcp` ✅
- **WS**: `0.0.0.0:3001->3001/tcp`
- **Postgres**: `0.0.0.0:5432->5432/tcp`
- **Redis**: `0.0.0.0:6379->6379/tcp`

### Server Information
- **Container IP**: 172.18.0.8
- **External IP**: 3.84.244.161
- **Domain**: ec2-3-84-244-161.compute-1.amazonaws.com
- **OS**: Windows → Docker → Alpine Linux

### Next Steps
1. Open port 3000 in security group (see above)
2. Test external access
3. If still blocked, check:
   - Instance-level firewall (iptables)
   - Docker firewall rules
   - VPC routing tables
   - Network ACLs

### Quick Fix Script
Save this as `fix-access.sh` on the EC2 instance:

```bash
#!/bin/bash
echo "Checking API accessibility..."

# Get instance ID
INSTANCE_ID=$(curl -s http://169.254.169.254/latest/meta-data/instance-id)
echo "Instance ID: $INSTANCE_ID"

# Get security group ID
SG_ID=$(aws ec2 describe-instances \
  --instance-ids $INSTANCE_ID \
  --query 'Reservations[0].Instances[0].SecurityGroups[0].GroupId' \
  --output text)

echo "Security Group: $SG_ID"

# Check if rule exists
if aws ec2 describe-security-groups \
  --group-ids $SG_ID \
  --query "SecurityGroups[0].IpPermissions[?FromPort==\`3000\`]" \
  --output text | grep -q 3000; then
  echo "Port 3000 rule already exists"
else
  echo "Adding port 3000 rule..."
  aws ec2 authorize-security-group-ingress \
    --group-id $SG_ID \
    --protocol tcp \
    --port 3000 \
    --cidr 0.0.0.0/0
  echo "Port 3000 opened!"
fi

# Test access
echo "Testing API..."
sleep 2
curl -m 5 http://localhost:3000/health || echo "Health check failed"
```

Then run:
```bash
chmod +x fix-access.sh
./fix-access.sh
```

