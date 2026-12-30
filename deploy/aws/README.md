# ZapKart on AWS

A step-by-step guide to put ZapKart online on the AWS Free plan. Do the parts in order.
AWS changes its screens often, so a button may have a slightly different name than here.

## What we build

```text
shopper's browser ─┐                    ┌─► shop files     zapkart.dpdns.org
team's browser ────┼─► EC2 server:      ├─► admin files    admin.zapkart.dpdns.org
both ──────────────┘   Caddy (HTTPS) ───┴─► the API        api.zapkart.dpdns.org
                                              ├─► RDS (MySQL)
                                              ├─► S3 bucket (uploaded photos)
                                              └─► MongoDB Atlas, Gmail, Razorpay test, Google Maps
```

| AWS service | Its one job |
|---|---|
| **EC2** | A computer you rent. The API and both websites run on it. |
| **RDS** | MySQL that AWS looks after: backups, updates. |
| **S3** | Keeps the uploaded photos. |
| **IAM** | Who may do what. The server gets a "role", so no keys are stored on it. |

The names (`zapkart.dpdns.org`) stay on DigitalPlat's own free DNS, so we don't need Route 53.

**Why no CloudFront?** Our account is the new, simple kind of AWS account, which only works in Mumbai. CloudFront
needs its HTTPS certificate made in the US (`us-east-1`), and that needs the paid plan. Caddy gets free certificates by itself.

## Money: read this before you open the account

- The Free plan gives **$100 in credits**, and up to $100 more for trying some services (AWS shows them on the console's home page).
- It ends **6 months after you open the account, or when the credits run out**, whichever comes first. On the Free plan you are not charged.
- At the end the account is closed. The data is kept for 90 days, and only comes back if you move to the paid plan. **Move to the free options before that** (last part of this guide).
- It is only for people who **never had an AWS account**.
- Don't press "Upgrade plan", and don't turn on AWS Organizations or Control Tower: they switch the account to the paid plan.
- It costs about **$32 a month** (Mumbai prices, checked 2026-12-30): server $8, its fixed address $4, database $18, disk and small things $2 to $3. So $100 lasts about **3 months**. Look at your credits every week.

The 6 months start on the day you sign up. Open the account on a day you have time to do the parts below.

## 1. The account

1. Sign up at <https://aws.amazon.com/free>. Check at <https://settings.aws.com/billing> that the plan says **Free**.
2. Turn on two-step login (MFA) in <https://settings.aws.com>.
3. **Billing and Cost Management → Budgets → Create budget**: a monthly cost budget of $30 that sends you an email.

This kind of account has no "root" user and needs no extra admin user. It always works in **Mumbai (ap-south-1)**.
If a screen offers **Upgrade** or **Activate advanced features**, don't press it: that is the paid plan.

## 2. The S3 bucket for photos

Bucket names are shared by everybody on AWS, so end yours with something of your own.
**S3 → Create bucket**: `zapkart-photos-…`. Keep every default, and above all keep **Block all public access** on.

## 3. A role for the server

1. **IAM → Policies → Create policy → JSON**. Paste [server-role-policy.json](server-role-policy.json) with your bucket name (it is there twice). Name it `zapkart-server`.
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

Atlas → **Network Access**. If the list already has `0.0.0.0/0` (needed for the Vercel copy), there is nothing to do.
Otherwise: **Add IP address** → the server's Elastic IP.

## 7. Names (DigitalPlat DNS)

On <https://dashboard.digitalplat.org>, open the domain → **DNS**, and add three records.
Type **A**, value = the Elastic IP, TTL 300, and the name: `@` or empty (the shop), `admin`, `api`.

Check it on your Mac: `dig +short api.zapkart.dpdns.org` must print the Elastic IP. The same for the other two.
Wait for this before part 8, because Caddy can only get certificates for names that point at the server.

## 8. Set up the server

**EC2 → zapkart-api → Connect → EC2 Instance Connect → Connect** opens a terminal in the browser. Then:

```bash
sudo mkdir -p /opt/zapkart && sudo chown ubuntu:ubuntu /opt/zapkart
git clone https://github.com/Keshav9175/ZapKart-.git /opt/zapkart/app
cp /opt/zapkart/app/deploy/aws/deploy.conf.example /opt/zapkart/deploy.conf
nano /opt/zapkart/deploy.conf        # your bucket name
bash /opt/zapkart/app/deploy/aws/setup-server.sh
```

Now the secret settings (database, email, Razorpay, maps). Two helpers move them without showing them on the screen:

1. On your **Mac**, in the project folder: `bash deploy/aws/copy-settings.sh`. It copies them from the Vercel settings.
2. On the **server**: `bash /opt/zapkart/app/deploy/aws/set-secrets.sh THE-RDS-ENDPOINT`.
   It asks for the database password first, then for the settings you copied (paste, then Enter twice).
   Nothing appears while you paste. That is normal. It ends with "Saved: …".

To change a line by hand: `nano /opt/zapkart/app/backend/.env`.

In `nano`: Ctrl+O and Enter saves, Ctrl+X closes.

In `.env`, keep the database name `zapkart_live` in `MONGO_URI`. Your Mac uses `zapkart`, and the two must never mix.
Never copy `DATA_KEY` or `JWT_SECRET` from your Mac: the script made new ones. Save the new `DATA_KEY` in your password manager.

## 9. Go online

```bash
bash /opt/zapkart/app/deploy/aws/deploy.sh
```

The first time, fill the empty shop with the sample products, and make yourself the super admin:

```bash
cd /opt/zapkart/app/backend
npm run db:seed:live
npm run admin:create -- --name "Your Name" --email you@example.com
```

**Every later update** is one command: merge the pull request on GitHub, then run `deploy.sh` again.

## 10. Check it

- `https://api.zapkart.dpdns.org/api/v1/health` says `"status":"ok"`
- the shop opens, and `https://zapkart.dpdns.org/category/dairy` opens directly too
- sign up with your email: the code arrives, and you stay logged in after a reload
- place a cash order, and see it in the admin
- in the admin, upload a product photo, and see it in the shop

## When something is wrong

| What you see | Look here |
|---|---|
| The API doesn't start | `sudo journalctl -u zapkart-api -n 50` (it names the wrong line of `.env`) |
| `ETIMEDOUT` to MySQL | RDS → Connected compute resources: is `zapkart-api` there? |
| MongoDB can't connect | Atlas → Network Access: is the Elastic IP there? |
| No HTTPS on an address | Does `dig` show the Elastic IP? Then `sudo journalctl -u caddy -n 50` |
| A website is empty or 404 | Did `deploy.sh` finish? `ls /opt/zapkart/www/web` must show `index.html` |
| Photos don't show, or `AccessDenied` in the log | Part 3: the bucket name in the policy, and the role on the server |

Never paste `.env` in a chat or a screenshot: it holds every password.

## Moving to the free options

Start in month 5, or when about $20 of the credits is left. Nothing in the code is tied to AWS:

- **MySQL**: `mysqldump` from RDS, load it into TiDB Cloud, change `MYSQL_URL`, and remove `MYSQL_CA`.
- **Photos**: download them from the bucket. Any storage that speaks the S3 language works: set `S3_ENDPOINT` and its keys. Without `S3_BUCKET`, photos stay on the server's disk.
- **MongoDB** stays where it is.
- Keep the same `DATA_KEY`, or saved bank accounts can't be read.
- Keep the same three addresses, and nothing changes for visitors.
