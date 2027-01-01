variable "aws_account_id" {
  description = "The 12-digit AWS account to use. Terraform refuses to run in any other."
  type        = string
}

variable "budget_email" {
  description = "Who gets an email when the spending passes the budget"
  type        = string
}

variable "team_cidrs" {
  description = "Addresses that may open staging, Grafana and Prometheus, for example [\"203.0.113.7/32\"]"
  type        = list(string)
  default     = []

  validation {
    condition     = !contains(var.team_cidrs, "0.0.0.0/0")
    error_message = "These pages have no login. List the team's own addresses, not the whole internet."
  }
}

variable "region" {
  description = "AWS region"
  type        = string
  default     = "us-east-1"
}

variable "instance_type" {
  description = "Server size. This one has 2 CPUs and 8 GB of memory."
  type        = string
  default     = "m7i-flex.large"
}

variable "monthly_budget_usd" {
  description = "Monthly budget in US dollars"
  type        = string
  default     = "20"
}

variable "github_subject" {
  description = <<-EOT
    How GitHub names this repository when it signs in to AWS. The numbers are GitHub's
    IDs for the owner and the repository. To look it up:
    gh api repos/OWNER/REPO/actions/oidc/customization/sub --jq .sub_claim_prefix
  EOT
  type        = string
  default     = "repo:AbdullahSajjad-1@209827799/ledgerline@1495063807"
}
