# Uncomment and customize once your S3 state bucket and DynamoDB lock table exist.
# Keep terraform.tfstate out of git if using local state.

# terraform {
#   backend "s3" {
#     bucket         = "hostops-tf-state"
#     key            = "prod/terraform.tfstate"
#     region         = "ap-south-1"
#     dynamodb_table = "hostops-tf-locks"
#     encrypt        = true
#   }
# }
