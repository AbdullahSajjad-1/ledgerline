output "app_url" {
  description = "Production"
  value       = "http://${aws_instance.server.public_ip}"
}

output "team_urls" {
  description = "Only open to the addresses in team_cidrs"
  value = {
    staging    = "http://${aws_instance.server.public_ip}:30081"
    grafana    = "http://${aws_instance.server.public_ip}:30030/d/ledgerline"
    prometheus = "http://${aws_instance.server.public_ip}:30090/alerts"
  }
}

output "github_variables" {
  description = "Run these once, so the CD workflow deploys here"
  value       = <<-EOT
    gh variable set AWS_ROLE_ARN --body "${aws_iam_role.deploy.arn}"
    gh variable set AWS_REGION --body "${var.region}"
    gh variable set AWS_INSTANCE_ID --body "${aws_instance.server.id}"
    gh variable set S3_BUCKET --body "${aws_s3_bucket.main.bucket}"
  EOT
}

output "open_a_shell" {
  description = "A terminal on the server, without SSH"
  value       = "aws ssm start-session --region ${var.region} --target ${aws_instance.server.id}"
}
