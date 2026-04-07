# Quick Fix Command

## If you have SSH access to your EC2 server

SSH into your server and run this single command:

```bash
aws ec2 authorize-security-group-ingress \
  --group-id $(aws ec2 describe-instances --instance-ids $(curl -s http://169.254.169.254/latest/meta-data/instance-id) --query 'Reservations[0].Instances[0].SecurityGroups[0].GroupId' --output text) \
  --protocol tcp \
  --port 3000 \
  --cidr 0.0.0.0/0
```

Or copy and run the fix script:

```bash
curl -s https://raw.githubusercontent.com/your-repo/fix-security-group.sh | bash
```

Or use our local script:

```bash
cd docker
./fix-security-group.sh
```

## Alternative: Manual AWS Console Method

1. Go to https://console.aws.amazon.com/ec2/
2. Click "Instances" → Find your instance
3. Click instance → Security tab
4. Click security group name
5. Click "Edit inbound rules"
6. Click "Add rule":
   - Type: Custom TCP
   - Port: 3000
   - Source: 0.0.0.0/0
7. Click "Save rules"

## Test After Fixing

```bash
curl http://3.84.244.161:3000/health
curl http://3.84.244.161:3000/api/v1/tickers
```

