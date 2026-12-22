# ZapKart on AWS

A step-by-step guide to put ZapKart online on the AWS Free plan. Do the parts in order.
AWS changes its screens often, so a button may have a slightly different name than here.

## What we build

```text
shopper's browser ──► CloudFront ──► S3 bucket (shop files)       zapkart.dpdns.org
team's browser ─────► CloudFront ──► S3 bucket (admin files)      admin.zapkart.dpdns.org
both ───────────────► EC2 server: Caddy ──► the API (NestJS)      api.zapkart.dpdns.org
                                              ├─► RDS (MySQL)
                                              ├─► S3 bucket (uploaded photos)
                                              └─► MongoDB Atlas, Gmail, Razorpay test, Google Maps
```

| AWS service | Its one job |
|---|---|
| **EC2** | A computer you rent. The API runs on it. |
| **RDS** | MySQL that AWS looks after: backups, updates. |
| **S3** | Keeps files: the two built websites and the uploaded photos. |
| **CloudFront** | Copies the website files to places near the shopper, and adds HTTPS. |
| **Route 53** | DNS: turns names like `zapkart.dpdns.org` into addresses. |
| **ACM** | Free HTTPS certificates for CloudFront. |
| **IAM** | Who may do what. The server gets a "role", so no keys are stored on it. |

## Money: read this before you open the account

- The Free plan gives **$100 in credits**, and up to $100 more for trying some services (AWS shows them on the console's home page).
- It ends **6 months after you open the account, or when the credits run out**, whichever comes first. On the Free plan you are not charged.
- At the end the account is closed. The data is kept for 90 days, and only comes back if you move to the paid plan. **Move to the free options before that** (last part of this guide).
- It is only for people who **never had an AWS account**.
- Don't press "Upgrade plan", and don't turn on AWS Organizations or Control Tower: they switch the account to the paid plan.
- Our own rough guess is about $28 a month, so $100 would last about 3.5 months. This was **not checked** against Mumbai prices: put the parts in <https://calculator.aws> first, and look at your credits every week.

The 6 months start on the day you sign up. Open the account on a day you have time to do the parts below.

## 1. The account

1. Sign up at <https://aws.amazon.com/free> and choose the **Free plan**.
2. Turn on two-step login for the main ("root") user: your name at the top right → **Security credentials** → **Multi-factor authentication**.
3. **Billing and Cost Management → Budgets → Create budget**: make a monthly cost budget of $30 that sends you an email.
4. **IAM → Users → Create user**: a user for yourself with console access and the policy `AdministratorAccess`. Turn on two-step login for it too. Use this user from now on, not root.
5. At the top right, choose the region **Asia Pacific (Mumbai) ap-south-1**. Stay in it, except where this guide says otherwise.

## 2. Three S3 buckets

Bucket names are shared by everybody on AWS, so end yours with something of your own.
**S3 → Create bucket**, three times. Keep every default, and above all keep **Block all public access** on.

- `zapkart-web-…` for the shop
- `zapkart-admin-…` for the admin
- `zapkart-photos-…` for uploaded photos

## 3. A role for the server

1. **IAM → Policies → Create policy → JSON**. Paste [server-role-policy.json](server-role-policy.json) with your three bucket names (each is there twice). Name it `zapkart-server`.
2. **IAM → Roles → Create role → AWS service → EC2**. Pick the policy `zapkart-server`. Name the role `zapkart-server`.

## 4. The server (EC2)

**EC2 → Launch instance**:

| Setting | Value |
|---|---|
| Name | `zapkart-api` |
| System | Ubuntu Server 24.04 LTS, **64-bit (Arm)** |
| Instance type | `t4g.small` |
| Key pair | Proceed without a key pair (we use the browser terminal) |
| Network → Security group | Create one, named `zapkart-api` |
| Rule 1 | SSH, source: the prefix list `com.amazonaws.ap-south-1.ec2-instance-connect` |
| Rules 2 and 3 | HTTP and HTTPS, source: Anywhere |
| Storage | 20 GB gp3 |
| Advanced → IAM instance profile | `zapkart-server` |

Port 8080 must **not** be in the list: visitors only reach the API through Caddy.

Then **EC2 → Elastic IPs → Allocate**, and **Associate** it with `zapkart-api`. The server now keeps this address after a restart. Write it down.

## 5. The database (RDS)

**RDS → Create database**, with the full (standard) settings:

| Setting | Value |
|---|---|
| Engine | MySQL 8.4 |
| Template | Free tier / Sandbox |
| Name | `zapkart` |
| Master username | `zapkart` |
| Password | Your own, long, **only letters and numbers**. Save it in your password manager. |
| Instance | `db.t4g.micro` |
| Storage | 20 GB gp3, storage autoscaling **off** |
| Connectivity | **Connect to an EC2 compute resource** → `zapkart-api` |
| Public access | **No** |
| Additional → Initial database name | `zapkart` |
| Additional → Backups | 1 day |

"Connect to an EC2 compute resource" opens the door between the server and the database, and for nobody else.
When it says *Available*, copy the **Endpoint** (it ends in `.rds.amazonaws.com`).

## 6. Let the server into MongoDB Atlas

Atlas → **Network Access → Add IP address** → the server's Elastic IP.

## 7. Names (Route 53)

1. **Route 53 → Hosted zones → Create hosted zone**: `zapkart.dpdns.org`, public. (About $0.50 a month, from the credits.)
2. Open it and copy the four names in the **NS** record (`ns-….awsdns-….`).
3. On DigitalPlat, open the domain and replace its name servers with those four. This can take a few hours to work everywhere.
4. Back in the hosted zone → **Create record**: name `api`, type **A**, value = the Elastic IP.

Check it on your Mac: `dig +short api.zapkart.dpdns.org` must print the Elastic IP.

## 8. The certificate

Switch the region to **US East (N. Virginia) us-east-1**. CloudFront only reads certificates from there.

**Certificate Manager → Request → Public**: `zapkart.dpdns.org` and `*.zapkart.dpdns.org`, DNS validation.
Then press **Create records in Route 53**, and wait for *Issued*. Switch back to Mumbai.

## 9. CloudFront, twice

**CloudFront → Create distribution**, once for each website:

| Setting | Shop | Admin |
|---|---|---|
| Domain | `zapkart.dpdns.org` | `admin.zapkart.dpdns.org` |
| Origin | the `zapkart-web-…` bucket | the `zapkart-admin-…` bucket |
| Private bucket access | Yes, let CloudFront update the bucket policy | the same |
| Pricing | **Pay as you go** | the same |
| Security (WAF) | **Off** (it costs money) | the same |
| Viewer protocol | Redirect HTTP to HTTPS | the same |
| Cache policy | `CachingOptimized` | the same |
| Response headers policy | `SecurityHeadersPolicy` | the same |
| Certificate | the one from part 8 | the same |
| Default root object | `index.html` | the same |

- CloudFront's $0 "Free" flat-rate plan is not open to accounts on the AWS Free Tier. Pay as you go has its own free amount every month (1 TB and 10 million requests), far more than we need.
- After creating each one: **Error pages → Create custom error response**, for **403** and again for **404** → response page `/index.html`, code **200**. Without this, opening `/cart` directly shows an error, because the page exists only inside the React app.
- If CloudFront didn't make the DNS records itself: **Route 53 → Create record**, type **A**, turn on **Alias** → CloudFront distribution. Once with an empty name (the shop), once with `admin`.

## 10. Set up the server

**EC2 → zapkart-api → Connect → EC2 Instance Connect → Connect** opens a terminal in the browser. Then:

```bash
sudo mkdir -p /opt/zapkart && sudo chown ubuntu:ubuntu /opt/zapkart
git clone https://github.com/Keshav9175/ZapKart-.git /opt/zapkart/app
cp /opt/zapkart/app/deploy/aws/deploy.conf.example /opt/zapkart/deploy.conf
nano /opt/zapkart/deploy.conf        # your three bucket names
bash /opt/zapkart/app/deploy/aws/setup-server.sh
nano /opt/zapkart/app/backend/.env   # the TODO lines
```

In `nano`: Ctrl+O and Enter saves, Ctrl+X closes.

In `.env`, keep the database name `zapkart_live` in `MONGO_URI`. Your Mac uses `zapkart`, and the two must never mix.
Never copy `DATA_KEY` or `JWT_SECRET` from your Mac: the script made new ones. Save the new `DATA_KEY` in your password manager.

## 11. Go online

```bash
bash /opt/zapkart/app/deploy/aws/deploy.sh
```

The first time, fill the empty shop with the sample products, and make yourself the super admin:

```bash
cd /opt/zapkart/app/backend
ALLOW_SAMPLE_DATA=yes npm run db:seed
npm run admin:create -- --name "Your Name" --email you@example.com
```

**Every later update** is one command: merge the pull request on GitHub, then run `deploy.sh` again.

## 12. Check it

- `https://api.zapkart.dpdns.org/api/v1/health` says `"status":"ok"`
- the shop opens, and `https://zapkart.dpdns.org/cart` opens directly too
- sign up with your email: the code arrives, and you stay logged in after a reload
- place a cash order, and see it in the admin
- in the admin, upload a product photo, and see it in the shop

## When something is wrong

| What you see | Look here |
|---|---|
| The API doesn't start | `sudo journalctl -u zapkart-api -n 50` (it names the wrong line of `.env`) |
| `ETIMEDOUT` to MySQL | RDS → Connected compute resources: is `zapkart-api` there? |
| MongoDB can't connect | Atlas → Network Access: is the Elastic IP there? |
| No HTTPS on the `api` address | Does `dig` show the Elastic IP? Then `sudo journalctl -u caddy -n 50` |
| A website says *Access Denied* | Part 9: the bucket policy, and the two error pages |
| Photos don't show, or `AccessDenied` in the log | Part 3: the bucket names in the policy, and the role on the server |

Never paste `.env` in a chat or a screenshot: it holds every password.

## Moving to the free options

Start in month 5, or when about $20 of the credits is left. Nothing in the code is tied to AWS:

- **MySQL**: `mysqldump` from RDS, load it into TiDB Cloud, change `MYSQL_URL`, and remove `MYSQL_CA`.
- **Photos**: `aws s3 sync` them out. Any storage that speaks the S3 language works: set `S3_ENDPOINT` and its keys. Without `S3_BUCKET`, photos stay on the server's disk.
- **MongoDB** stays where it is.
- Keep the same `DATA_KEY`, or saved bank accounts can't be read.
- Keep the same three addresses, and nothing changes for visitors.
