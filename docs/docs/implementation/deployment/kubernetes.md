---
sidebar_position: 2
title: Kubernetes
description: Kubernetes deployment for production
---

# Kubernetes Deployment

## Namespace and Config

```yaml
# namespace.yaml
apiVersion: v1
kind: Namespace
metadata:
  name: mas
  labels:
    app: multi-agent-system
---
# configmap.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: mas-config
  namespace: mas
data:
  TEMPORAL_ADDRESS: "temporal:7233"
  NEO4J_URI: "bolt://neo4j:7687"
  REDIS_URL: "redis://redis:6379"
  OTEL_EXPORTER_OTLP_ENDPOINT: "http://otel-collector:4317"
```

## API Deployment

```yaml
# api-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: mas-api
  namespace: mas
spec:
  replicas: 3
  selector:
    matchLabels:
      app: mas-api
  template:
    metadata:
      labels:
        app: mas-api
    spec:
      containers:
      - name: api
        image: mas-api:latest
        ports:
        - containerPort: 8000
        envFrom:
        - configMapRef:
            name: mas-config
        - secretRef:
            name: mas-secrets
        resources:
          requests:
            memory: "512Mi"
            cpu: "250m"
          limits:
            memory: "1Gi"
            cpu: "500m"
        livenessProbe:
          httpGet:
            path: /health
            port: 8000
          initialDelaySeconds: 10
          periodSeconds: 30
        readinessProbe:
          httpGet:
            path: /ready
            port: 8000
          initialDelaySeconds: 5
          periodSeconds: 10
---
apiVersion: v1
kind: Service
metadata:
  name: mas-api
  namespace: mas
spec:
  selector:
    app: mas-api
  ports:
  - port: 8000
    targetPort: 8000
  type: ClusterIP
```

## Worker Deployment

```yaml
# worker-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: mas-worker
  namespace: mas
spec:
  replicas: 5
  selector:
    matchLabels:
      app: mas-worker
  template:
    metadata:
      labels:
        app: mas-worker
    spec:
      containers:
      - name: worker
        image: mas-worker:latest
        envFrom:
        - configMapRef:
            name: mas-config
        - secretRef:
            name: mas-secrets
        resources:
          requests:
            memory: "1Gi"
            cpu: "500m"
          limits:
            memory: "2Gi"
            cpu: "1000m"
```

## Horizontal Pod Autoscaler

```yaml
# hpa.yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: mas-worker-hpa
  namespace: mas
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: mas-worker
  minReplicas: 3
  maxReplicas: 20
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
  - type: Resource
    resource:
      name: memory
      target:
        type: Utilization
        averageUtilization: 80
```

## Ingress

```yaml
# ingress.yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: mas-ingress
  namespace: mas
  annotations:
    nginx.ingress.kubernetes.io/rewrite-target: /
spec:
  rules:
  - host: mas.example.com
    http:
      paths:
      - path: /api
        pathType: Prefix
        backend:
          service:
            name: mas-api
            port:
              number: 8000
```

## Summary

| Component | Replicas | Resources |
|-----------|----------|-----------|
| API | 3 | 512Mi-1Gi |
| Worker | 5-20 | 1Gi-2Gi |
| Temporal | 3 | 1Gi-2Gi |
