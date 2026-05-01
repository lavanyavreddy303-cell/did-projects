#!/bin/bash

# Production Deployment Script for DID System
# This script handles secure deployment with environment validation

set -e  # Exit on any error

echo "🚀 Starting DID System Production Deployment"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if running as root (not recommended for production)
if [[ $EUID -eq 0 ]]; then
    print_warning "Running as root is not recommended for production deployments"
fi

# Validate environment
validate_environment() {
    print_status "Validating environment configuration..."

    # Check if .env file exists
    if [[ ! -f ".env" ]]; then
        print_error ".env file not found. Please copy .env.example to .env and configure it."
        exit 1
    fi

    # Check required environment variables
    required_vars=("JWT_SECRET" "JWT_REFRESH_SECRET" "ENCRYPTION_KEY" "BLOCKCHAIN_RPC_URL" "PRIVATE_KEY")
    for var in "${required_vars[@]}"; do
        if [[ -z "${!var}" ]]; then
            print_error "Required environment variable $var is not set"
            exit 1
        fi
    done

    # Validate JWT secret length
    if [[ ${#JWT_SECRET} -lt 32 ]]; then
        print_error "JWT_SECRET must be at least 32 characters long"
        exit 1
    fi

    print_status "Environment validation passed"
}

# Install dependencies
install_dependencies() {
    print_status "Installing dependencies..."

    # Check if npm is installed
    if ! command -v npm &> /dev/null; then
        print_error "npm is not installed. Please install Node.js and npm first."
        exit 1
    fi

    # Install backend dependencies
    if [[ -f "package.json" ]]; then
        npm ci --only=production
        print_status "Backend dependencies installed"
    fi

    # Install frontend dependencies if present
    if [[ -d "../frontend" && -f "../frontend/package.json" ]]; then
        cd ../frontend
        npm ci --only=production
        npm run build
        cd ../backend
        print_status "Frontend built successfully"
    fi
}

# Run security audit
run_security_audit() {
    print_status "Running security audit..."

    # Run npm audit
    if npm audit --audit-level=moderate; then
        print_status "Security audit passed"
    else
        print_warning "Security vulnerabilities found. Please review and fix them."
    fi
}

# Build and optimize
build_application() {
    print_status "Building application..."

    # Create necessary directories
    mkdir -p logs
    mkdir -p uploads

    # Set proper permissions
    chmod 755 .
    chmod 644 *.js
    chmod 600 .env

    print_status "Application built successfully"
}

# Start application with PM2
start_application() {
    print_status "Starting application with PM2..."

    # Check if PM2 is installed
    if ! command -v pm2 &> /dev/null; then
        print_error "PM2 is not installed. Installing PM2..."
        npm install -g pm2
    fi

    # Stop existing application if running
    pm2 stop ecosystem.config.js || true
    pm2 delete ecosystem.config.js || true

    # Start with PM2
    pm2 start ecosystem.config.js --env production

    # Save PM2 configuration
    pm2 save

    # Show status
    pm2 status

    print_status "Application started successfully"
}

# Health check
health_check() {
    print_status "Performing health check..."

    # Wait for application to start
    sleep 10

    # Get the port from environment or default
    PORT=${PORT:-3000}

    # Perform health check
    if curl -f http://localhost:$PORT/health > /dev/null 2>&1; then
        print_status "Health check passed"
    else
        print_error "Health check failed. Please check application logs."
        pm2 logs
        exit 1
    fi
}

# Setup monitoring (optional)
setup_monitoring() {
    print_status "Setting up monitoring..."

    # Setup log rotation
    pm2 install pm2-logrotate
    pm2 set pm2-logrotate:max_size 10M
    pm2 set pm2-logrotate:retain 7

    print_status "Monitoring setup completed"
}

# Main deployment function
main() {
    print_status "Starting production deployment..."

    validate_environment
    install_dependencies
    run_security_audit
    build_application
    start_application
    health_check
    setup_monitoring

    print_status "🎉 Deployment completed successfully!"
    print_status "Application is running at http://localhost:${PORT:-3000}"
    print_status "Use 'pm2 logs' to view application logs"
    print_status "Use 'pm2 monit' to monitor application"
}

# Handle command line arguments
case "${1:-}" in
    "validate")
        validate_environment
        ;;
    "install")
        install_dependencies
        ;;
    "audit")
        run_security_audit
        ;;
    "build")
        build_application
        ;;
    "start")
        start_application
        ;;
    "health")
        health_check
        ;;
    "stop")
        pm2 stop ecosystem.config.js || true
        pm2 delete ecosystem.config.js || true
        print_status "Application stopped"
        ;;
    "restart")
        pm2 restart ecosystem.config.js
        print_status "Application restarted"
        ;;
    *)
        main
        ;;
esac