---
title: Deployment Guide
tags: [infrastructure, runbook]
---

# Deployment Guide

This guide covers the standard deployment workflow for all services.

## Prerequisites

- Docker installed and running
- AWS CLI authenticated (`aws sts get-caller-identity`)
- Access to the `production` environment in GitHub Actions

## Steps

1. Merge your PR to `main` — the CI pipeline runs automatically
2. GitHub Actions runs: Test → Build → Security (`npm audit`) → Deploy
3. Deployment uses `docker buildx` for multi-arch images
4. The container is pushed to ECR and the ECS service is updated

## Rollback

If the deployment fails, revert with:

```bash
git revert HEAD
git push origin main
```

ECS keeps the previous task definition; trigger a manual rollback from the AWS console if needed.
