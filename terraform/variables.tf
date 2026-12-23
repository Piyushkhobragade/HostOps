variable "aws_region" {
  description = "AWS region for HostOps deployment"
  type        = string
  default     = "ap-south-1"
}

variable "project_name" {
  description = "Prefix used when naming AWS resources"
  type        = string
  default     = "hostops"
}

variable "environment" {
  description = "Deployment environment name"
  type        = string
  default     = "prod"
}

variable "vpc_cidr" {
  description = "CIDR block for the HostOps VPC"
  type        = string
  default     = "10.0.0.0/16"
}

variable "public_subnet_cidr" {
  description = "CIDR block for public subnet hosting EC2"
  type        = string
  default     = "10.0.1.0/24"
}

variable "instance_type" {
  description = "EC2 instance size for running Docker Compose stack"
  type        = string
  default     = "t3.small"
}

variable "key_name" {
  description = "Existing EC2 key pair name for SSH access"
  type        = string
}

variable "allowed_ssh_cidr" {
  description = "CIDR allowed to SSH into the EC2 host (restrict to your IP)"
  type        = string
  validation {
    condition     = can(cidrnetmask(var.allowed_ssh_cidr)) && can(regex("/32$", var.allowed_ssh_cidr))
    error_message = "Set allowed_ssh_cidr to the administrator's IPv4 address with a /32 prefix."
  }
}
