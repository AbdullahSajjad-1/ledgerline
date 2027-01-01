# One AWS server that runs the whole project on k3s, a small Kubernetes.
# terraform apply creates everything here. terraform destroy removes it.

terraform {
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

provider "aws" {
  region = var.region

  # Stops Terraform if you are signed in to a different AWS account by mistake
  allowed_account_ids = [var.aws_account_id]

  default_tags {
    tags = { Project = "ledgerline" }
  }
}

# ---------------------------------------------------------------- network

resource "aws_vpc" "main" {
  cidr_block           = "10.0.0.0/16"
  enable_dns_hostnames = true
  tags                 = { Name = "ledgerline" }
}

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id
  tags   = { Name = "ledgerline" }
}

resource "aws_subnet" "public" {
  vpc_id                  = aws_vpc.main.id
  cidr_block              = "10.0.1.0/24"
  map_public_ip_on_launch = true
  tags                    = { Name = "ledgerline-public" }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id
  tags   = { Name = "ledgerline-public" }

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }
}

resource "aws_route_table_association" "public" {
  subnet_id      = aws_subnet.public.id
  route_table_id = aws_route_table.public.id
}

# There is no SSH port. We reach the server through AWS Systems Manager instead.
resource "aws_security_group" "server" {
  name        = "ledgerline-server"
  description = "Ledgerline server"
  vpc_id      = aws_vpc.main.id

  ingress {
    description = "Production app, open to everyone"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  # Staging, Grafana and Prometheus have no login, so only the team's addresses get in
  dynamic "ingress" {
    for_each = length(var.team_cidrs) > 0 ? { Staging = 30081, Grafana = 30030, Prometheus = 30090 } : {}
    content {
      description = "${ingress.key}, team only"
      from_port   = ingress.value
      to_port     = ingress.value
      protocol    = "tcp"
      cidr_blocks = var.team_cidrs
    }
  }

  egress {
    description = "Downloads: images, updates and this repository"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

# ---------------------------------------------------------------- server

# The newest Ubuntu 24.04 image, published by Canonical
data "aws_ssm_parameter" "ubuntu" {
  name = "/aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id"
}

resource "aws_instance" "server" {
  ami                    = data.aws_ssm_parameter.ubuntu.insecure_value
  instance_type          = var.instance_type
  subnet_id              = aws_subnet.public.id
  vpc_security_group_ids = [aws_security_group.server.id]
  iam_instance_profile   = aws_iam_instance_profile.server.name
  user_data              = file("${path.module}/server-setup.sh")
  tags                   = { Name = "ledgerline" }

  root_block_device {
    volume_type = "gp3"
    volume_size = 30
    encrypted   = true
  }

  # 2 lets pods use the server's AWS permissions. The app needs that to reach S3.
  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  # A newer Ubuntu image must not replace the server, because the database is on it
  lifecycle {
    ignore_changes = [ami, user_data]
  }

  # The setup script needs the internet as soon as the server starts
  depends_on = [aws_route_table_association.public]
}

# Lets Systems Manager control the server
resource "aws_iam_role" "server" {
  name = "ledgerline-server"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "ec2.amazonaws.com" }
    }]
  })
}

resource "aws_iam_role_policy_attachment" "server" {
  role       = aws_iam_role.server.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_instance_profile" "server" {
  name = "ledgerline-server"
  role = aws_iam_role.server.name
}

# ---------------------------------------------------------------- cost

resource "aws_budgets_budget" "monthly" {
  name         = "ledgerline"
  budget_type  = "COST"
  limit_amount = var.monthly_budget_usd
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  # Count what we use, even while free credits pay for it. Otherwise no email comes
  # until the credits are gone.
  cost_types {
    include_credit = false
  }

  # Emails us at a quarter of the budget, then when all of it is spent
  dynamic "notification" {
    for_each = [25, 100]
    content {
      comparison_operator        = "GREATER_THAN"
      notification_type          = "ACTUAL"
      threshold                  = notification.value
      threshold_type             = "PERCENTAGE"
      subscriber_email_addresses = [var.budget_email]
    }
  }
}
