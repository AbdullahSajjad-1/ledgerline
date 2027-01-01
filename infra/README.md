# AWS server

Terraform files for the server that runs staging, production and the monitoring.

| File | What it holds |
| --- | --- |
| `main.tf` | Network, server, its permissions, and the budget alert |
| `storage.tf` | The S3 bucket for receipts and database backups |
| `github.tf` | Lets the CD workflow deploy without a stored AWS key |
| `variables.tf` | Settings you can change |
| `outputs.tf` | The addresses, and the commands for step 3 |
| `server-setup.sh` | Runs once on the new server: installs k3s and copies this repository |

## Create it

You need [Terraform](https://developer.hashicorp.com/terraform/install), the [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) and the [GitHub CLI](https://cli.github.com). This costs money or free credits for as long as the server runs.

1. Sign in to AWS and check that it is the right account:

   ```bash
   aws sts get-caller-identity
   ```

2. Fill in your settings and create everything:

   ```bash
   cd infra
   cp terraform.tfvars.example terraform.tfvars   # then edit it
   terraform init
   terraform apply
   ```

3. Tell the CD workflow where to deploy. This prints four commands to run:

   ```bash
   terraform output -raw github_variables
   ```

4. Merge into `staging`, then into `production`. `terraform output` shows the addresses.

## Good to know

- One person runs Terraform. Its state file stays on that laptop, and without it Terraform cannot find or remove what it made.
- If the AWS account already has a GitHub sign-in provider, `apply` stops with `EntityAlreadyExists`. Import the existing one:
  `terraform import aws_iam_openid_connect_provider.github <its ARN>`
- Stopping the server saves money and keeps the data, but it gets a new address when it starts again. `terraform apply -refresh-only` shows it.

## Remove it

After the demo. This also deletes the database, the receipts and the backups.

```bash
terraform destroy
gh variable delete AWS_ROLE_ARN   # CD goes back to a temporary cluster
```
