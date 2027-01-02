# One private S3 bucket: receipts people upload, and daily copies of the database.

resource "aws_s3_bucket" "main" {
  bucket        = "ledgerline-${var.aws_account_id}" # bucket names are unique worldwide
  force_destroy = true                               # lets terraform destroy delete the files too
}

resource "aws_s3_bucket_public_access_block" "main" {
  bucket                  = aws_s3_bucket.main.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# The app has no login, so uploads are not kept for long
resource "aws_s3_bucket_lifecycle_configuration" "main" {
  bucket = aws_s3_bucket.main.id

  rule {
    id     = "delete-after-a-week"
    status = "Enabled"
    filter {}
    expiration { days = 7 }
  }
}

# The app and the backup job use the server's role. They can add backups but not read
# them, so someone who breaks into the app cannot download old copies of the database.
resource "aws_iam_role_policy" "storage" {
  name = "receipts-and-backups"
  role = aws_iam_role.server.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
        Resource = "${aws_s3_bucket.main.arn}/receipts/*"
      },
      {
        Effect   = "Allow"
        Action   = "s3:PutObject"
        Resource = "${aws_s3_bucket.main.arn}/backups/*"
      },
      {
        # Without this, S3 answers "access denied" instead of "not found" for a missing file
        Effect   = "Allow"
        Action   = "s3:ListBucket"
        Resource = aws_s3_bucket.main.arn
      },
    ]
  })
}
