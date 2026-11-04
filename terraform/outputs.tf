output "vpc_id" {
  description = "Created VPC ID"
  value       = aws_vpc.main.id
}

output "instance_id" {
  description = "EC2 instance ID"
  value       = aws_instance.hostops.id
}

output "public_ip" {
  description = "Public IP of the HostOps instance"
  value       = aws_instance.hostops.public_ip
}

output "app_url" {
  description = "Base URL for HostOps frontend"
  value       = "http://${aws_instance.hostops.public_ip}"
}
