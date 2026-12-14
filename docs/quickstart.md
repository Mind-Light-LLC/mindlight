# Quickstart

There are three ways to run Mind Light. Pick whichever fits your team.

## 1. Use in Your Browser (Free, No Setup)

Create a workspace at **[https://mindlight.studio/login](https://mindlight.studio/login)**.

- Free Standard tier for nonprofits with unlimited seats.
- Import CSVs, manage grants and restricted funds, approve changes, and export clean PDFs or `.docx` packets.
- Turn AI off anytime in `Settings > Phil`.

## 2. Run Locally on Your Computer (1 Command)

Clone this repository and run the starter script:

```bash
git clone https://github.com/Mind-Light-LLC/mindlight.git
cd mindlight
./start-local.sh
```

What `./start-local.sh` does:

- Starts local Supabase (if installed) or Docker Compose with Postgres 17.
- Boots the Mind Light web app at `http://localhost:5173`.
- Defaults to **Plain Mode** (`VITE_PHIL_MODE=off`) so you don't need any AI API keys to run or test the platform.

## 3. Deploy on Your Own AWS Account

501(c)(3) nonprofits typically receive \$1,000 to \$5,000 per year in **AWS Nonprofit Credits** through TechSoup. You can run Mind Light inside your own AWS account with [`packages/open-source/nonprofitSovereignStack.mjs`](../packages/open-source/nonprofitSovereignStack.mjs):

- **New database (`databaseMode: 'provision-aurora'`):** Creates a private VPC, customer-managed KMS encryption key, encrypted S3 vault, and Aurora Serverless v2 Postgres database.
- **Existing database (`databaseMode: 'existing-rds'`):** Installs Mind Light into a dedicated `mindlight` schema on your existing AWS RDS Postgres database without duplicating infrastructure.
- **Optional private AI (`philMode: 'bedrock'`):** Enables Amazon Bedrock inside your AWS account with prompt and completion logging turned off.
