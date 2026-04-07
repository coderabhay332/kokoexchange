# API Accessibility Issue - Solution Summary

## Problem
Cannot access `http://3.84.244.161:3000/api/v1/tickers` from external networks.

## Root Cause
**AWS Security Group** is blocking incoming traffic on port 3000 from external IPs.

## Changes Made to Fix the API

### 1. Server Binding Fix
**File**: `api/src/index.ts`

Changed from:
```typescript
app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});
```

To:
```typescript
const HOST = '0.0.0.0';
app.listen(PORT, HOST, () => {
    console.log(`Server is running on ${HOST}:${PORT}`);
});
```

**Why**: Explicitly binds to all network interfaces (0.0.0.0) instead of default (localhost only).

### 2. Network Timeout Fix
**File**: `api/src/routes/ticker.ts`

Added AbortController with 5-second timeout for external API calls to prevent hanging:
```typescript
const controller = new AbortController();
const timeoutId = setTimeout(() => controller.abort(), 5000);
const response = await fetch("https://api.backpack.exchange/api/v1/markets", {
    signal: controller.signal
});
clearTimeout(timeoutId);
```

### 3. Health Check Endpoint
**File**: `api/src/index.ts`

Added simple health check endpoint for monitoring:
```typescript
app.get("/health", (req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
});
```

## Current Status

✅ **API Server**: Running inside container  
✅ **Binding**: Correctly bound to 0.0.0.0:3000  
✅ **Health Check**: Working (`/health` endpoint responds)  
✅ **Ticker Endpoint**: Working inside container  
❌ **External Access**: Blocked by AWS Security Group

## Solution

### Quick Fix (Automated)
Run one of these scripts **on your EC2 instance**:

**Linux/macOS:**
```bash
cd docker
./fix-security-group.sh
```

**Windows (PowerShell):**
```powershell
cd docker
.\fix-security-group.ps1
```

These scripts will:
1. Detect your EC2 instance and security group
2. Check if port 3000 is already open
3. Automatically add a security group rule to open port 3000
4. Test the API accessibility
5. Provide security recommendations

### Manual Fix (AWS Console)

1. Go to **AWS Console** → **EC2** → **Instances**
2. Select your instance
3. Go to **Security** tab → Click security group name
4. Click **Edit inbound rules**
5. Add rule:
   - Type: Custom TCP
   - Port: 3000
   - Source: 0.0.0.0/0 (or your specific IP)
   - Description: API Access
6. Click **Save rules**

### Manual Fix (AWS CLI)

```bash
# Get your security group ID first
aws ec2 describe-instances \
  --instance-ids i-<your-instance-id> \
  --query 'Reservations[0].Instances[0].SecurityGroups[0].GroupId'

# Add rule (replace sg-xxxxx)
aws ec2 authorize-security-group-ingress \
  --group-id sg-xxxxx \
  --protocol tcp \
  --port 3000 \
  --cidr 0.0.0.0/0
```

## Testing

After opening the security group, test from any external machine:

```bash
# Test health endpoint
curl http://3.84.244.161:3000/health

# Test ticker endpoint
curl http://3.84.244.161:3000/api/v1/tickers
```

Expected responses:
- `/health`: `{"status":"ok","timestamp":"2025-10-30T..."}`
- `/api/v1/tickers`: Array of market ticker data

## Files Created

1. **docker/README-TROUBLESHOOTING.md** - Detailed troubleshooting guide
2. **docker/fix-security-group.sh** - Automated fix script for Linux/macOS
3. **docker/fix-security-group.ps1** - Automated fix script for Windows

## Docker Container Status

```bash
docker compose ps
```

Should show:
- `api`: `0.0.0.0:3000->3000/tcp` ✅

## Security Note

Opening port 3000 to the world (0.0.0.0/0) is **not secure for production**.

For production, restrict access:
- Use your specific IP: `CidrIp=YOUR_IP/32`
- Or use a VPN/private network
- Consider adding authentication/rate limiting

## Next Steps

1. ✅ Code changes are deployed and running
2. ⏳ **You need to**: Run the fix script or manually open security group
3. ⏳ Test external access
4. ⏳ Consider security restrictions for production

## Support

If the issue persists after opening the security group:
- Check: `docker compose logs api`
- Verify: `docker compose ps`
- Test from inside container: `docker compose exec api curl http://localhost:3000/health`
- Check EC2 instance logs for firewall issues

